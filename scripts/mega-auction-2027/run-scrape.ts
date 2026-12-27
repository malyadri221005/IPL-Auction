import {
  applyCreateDatabaseSql,
  assertConnectedToMegaAuctionDb,
  disconnectMegaAuctionPrisma,
  getMegaAuctionPrisma,
  getValidatedDatabaseUrl,
  toDecimalOrNull,
  verifyAndCountTables,
} from './database';
import {
  areLikelySamePlayerName,
  buildStablePlayerId,
  classifyMembershipFromOfficialStatus,
  loadOptionalShortlist,
  matchShortlistEntry,
  normalizePlayerName,
} from './normalize-player';
import { scrapeTeamsAndSquads } from './scrape-teams';
import { scrapeAuctionResults } from './scrape-auction-results';
import { writeSnapshot } from './shared-fetch';

async function upsertPlayerWithSafety(
  client: ReturnType<typeof getMegaAuctionPrisma>,
  input: {
    id: string;
    officialUuid: string | null;
    officialCricvizId: string | null;
    playerName: string;
    normalizedName: string;
    nationality: string | null;
    playerRole: string | null;
    isOverseas: boolean | null;
    isCapped: boolean | null;
    age: number | null;
    jerseyNumber: string | null;
    profileUrl: string | null;
    shortlistAuctionId: string | null;
  }
) {
  // Handle the case where a player previously existed under a hash ID and now has a verified official UUID
  let existing = await client.megaAuctionPlayer.findUnique({ where: { id: input.id } });
  if (!existing && input.officialUuid) {
    existing = await client.megaAuctionPlayer.findUnique({
      where: { official_player_uuid: input.officialUuid },
    });
  }
  const targetId = existing ? existing.id : input.id;

  return client.megaAuctionPlayer.upsert({
    where: { id: targetId },
    create: {
      id: targetId,
      official_player_uuid: input.officialUuid,
      official_cricviz_id: input.officialCricvizId,
      player_name: input.playerName,
      normalized_name: input.normalizedName,
      nationality: input.nationality,
      player_role: input.playerRole,
      is_overseas: input.isOverseas,
      is_capped: input.isCapped,
      age: input.age,
      jersey_number: input.jerseyNumber,
      profile_url: input.profileUrl,
      shortlist_auction_id: input.shortlistAuctionId,
    },
    update: {
      official_player_uuid: input.officialUuid ?? existing?.official_player_uuid ?? null,
      official_cricviz_id: input.officialCricvizId ?? existing?.official_cricviz_id ?? null,
      player_name: input.playerName,
      normalized_name: input.normalizedName,
      nationality: input.nationality ?? existing?.nationality ?? null,
      player_role: input.playerRole ?? existing?.player_role ?? null,
      is_overseas: input.isOverseas ?? existing?.is_overseas ?? null,
      is_capped: input.isCapped ?? existing?.is_capped ?? null,
      age: input.age ?? existing?.age ?? null,
      jersey_number: input.jerseyNumber ?? existing?.jersey_number ?? null,
      profile_url: input.profileUrl ?? existing?.profile_url ?? null,
      shortlist_auction_id: input.shortlistAuctionId ?? existing?.shortlist_auction_id ?? null,
    },
  });
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const force = args.has('--force');
  const skipDb = args.has('--dry-run');
  const initDb = args.has('--init-db');

  console.log('=== IPL 2027 MEGA AUCTION OFFICIAL SCRAPER ===');
  console.log(`Options: force=${force}, dryRun=${skipDb}, initDb=${initDb}`);

  // 1. Validate DB target strictly BEFORE any write
  if (!skipDb) {
    const target = getValidatedDatabaseUrl();
    console.log(`[DB GUARD] Validated target database: ${target.database} @ ${target.host}:${target.port}`);
    if (initDb) {
      applyCreateDatabaseSql();
    }
  }

  // 2. Load optional 282-player shortlist reference
  const shortlist = loadOptionalShortlist();
  if (shortlist.path) {
    console.log(`[SHORTLIST] Loaded ${shortlist.entries.length} reference entries from ${shortlist.path}`);
  } else {
    console.log('[SHORTLIST] No optional shortlist CSV found; proceeding without shortlist reference.');
  }

  // 3. Scrape official teams & squads
  const teamsOutput = await scrapeTeamsAndSquads({ force, delayMs: 1200 });
  const auctionOutput = await scrapeAuctionResults(teamsOutput.ssrSoldPlayers, { force, delayMs: 1200 });

  const allErrors = [...teamsOutput.errors, ...auctionOutput.errors];
  const allWarnings = [...auctionOutput.slugMismatchWarnings];

  const totalSquadRows = Object.values(teamsOutput.squadPlayersByTeam).reduce(
    (sum, arr) => sum + arr.length,
    0
  );
  console.log(`[SCRAPE] Teams extracted: ${teamsOutput.teams.length}`);
  console.log(`[SCRAPE] Squad rows extracted: ${totalSquadRows}`);
  console.log(`[SCRAPE] Auction SOLD extracted: ${auctionOutput.soldResults.length}`);
  console.log(`[SCRAPE] Auction UNSOLD extracted: ${auctionOutput.unsoldResults.length}`);
  console.log(`[SCRAPE] Flag->nationality mappings: ${JSON.stringify(teamsOutput.flagPositionNationalityMap)}`);
  if (allWarnings.length > 0) {
    console.log(`[SCRAPE] Source warnings (${allWarnings.length}):`);
    for (const w of allWarnings) console.log(`  - ${w}`);
  }
  if (allErrors.length > 0) {
    console.warn(`[SCRAPE] Errors (${allErrors.length}):`);
    for (const e of allErrors) console.warn(`  - ${e}`);
  }

  // Fail closed if we didn't get all 10 teams or zero squad rows
  if (teamsOutput.teams.length !== 10 || totalSquadRows === 0) {
    throw new Error(
      `Incomplete scrape: got ${teamsOutput.teams.length} teams and ${totalSquadRows} squad rows. Refusing to report success.`
    );
  }

  // Save merged scrape artifact for auditing
  writeSnapshot('merged_scrape_payload.json', {
    scrapedAt: new Date().toISOString(),
    sourceMetadata: teamsOutput.sourceMetadata,
    flagPositionNationalityMap: teamsOutput.flagPositionNationalityMap,
    teams: teamsOutput.teams,
    squadPlayersByTeam: teamsOutput.squadPlayersByTeam,
    soldResults: auctionOutput.soldResults,
    unsoldResults: auctionOutput.unsoldResults,
    warnings: allWarnings,
    errors: allErrors,
  });

  if (skipDb) {
    console.log('[DRY RUN] Skipping database writes.');
    return;
  }

  // 4. Write to verified `mega_auction_2027` database
  const client = getMegaAuctionPrisma();
  const activeDb = await assertConnectedToMegaAuctionDb(client);
  console.log(`[DB GUARD] Confirmed active connection database === "${activeDb}"`);

  const runRecord = await client.megaAuctionScrapeRun.create({
    data: {
      status: 'RUNNING',
      total_teams: teamsOutput.teams.length,
      source_metadata: {
        ...teamsOutput.sourceMetadata,
        shortlistPath: shortlist.path,
        shortlistCount: shortlist.entries.length,
        warningsCount: allWarnings.length,
        warnings: allWarnings,
        flagPositionNationalityMap: teamsOutput.flagPositionNationalityMap,
      },
    },
  });

  try {
    // Re-verify DB right before upserting teams
    await assertConnectedToMegaAuctionDb(client);
    const teamIdByCode = new Map<string, number>();
    for (const team of teamsOutput.teams) {
      const saved = await client.megaAuctionTeam.upsert({
        where: { team_code: team.teamCode },
        create: {
          team_code: team.teamCode,
          team_name: team.teamName,
          official_team_url: team.officialTeamUrl,
          auction_team_url: team.auctionTeamUrl,
          official_total_players: team.officialTotalPlayers,
          official_players_bought: team.officialPlayersBought,
          official_capped: team.officialCapped,
          official_uncapped: team.officialUncapped,
          official_overseas: team.officialOverseas,
          purse_total_cr: toDecimalOrNull(team.purseTotalCr),
          purse_spent_cr: toDecimalOrNull(team.purseSpentCr),
          retained_spent_cr: toDecimalOrNull(team.retainedSpentCr),
          purse_remaining_cr: toDecimalOrNull(team.purseRemainingCr),
        },
        update: {
          team_name: team.teamName,
          official_team_url: team.officialTeamUrl,
          auction_team_url: team.auctionTeamUrl,
          official_total_players: team.officialTotalPlayers,
          official_players_bought: team.officialPlayersBought,
          official_capped: team.officialCapped,
          official_uncapped: team.officialUncapped,
          official_overseas: team.officialOverseas,
          purse_total_cr: toDecimalOrNull(team.purseTotalCr),
          purse_spent_cr: toDecimalOrNull(team.purseSpentCr),
          retained_spent_cr: toDecimalOrNull(team.retainedSpentCr),
          purse_remaining_cr: toDecimalOrNull(team.purseRemainingCr),
        },
      });
      teamIdByCode.set(team.teamCode, saved.id);
    }

    // Build lookup of confirmed auction SOLD players for membership verification
    const soldByUuid = new Map<string, (typeof auctionOutput.soldResults)[number]>();
    const soldByNorm = new Map<string, (typeof auctionOutput.soldResults)[number]>();
    for (const sr of auctionOutput.soldResults) {
      if (sr.officialUuid) soldByUuid.set(sr.officialUuid, sr);
      soldByNorm.set(sr.normalizedName, sr);
    }

    // Re-verify DB before writing players + squad members
    await assertConnectedToMegaAuctionDb(client);
    const stablePlayerIdByUuid = new Map<string, string>();
    const stablePlayerIdByNorm = new Map<string, string>();
    const squadPlayersByTeamForAlias = new Map<
      string,
      Array<{ id: string; name: string; priceCr: number | null; officialStatusLabel: string | null }>
    >();
    const membershipCounts = { RETAINED: 0, AUCTION_PURCHASED: 0, TRADED: 0, UNKNOWN: 0 };

    for (const team of teamsOutput.teams) {
      const teamId = teamIdByCode.get(team.teamCode);
      if (!teamId) {
        allErrors.push(`Missing DB team_id for ${team.teamCode}`);
        continue;
      }
      const players = teamsOutput.squadPlayersByTeam[team.teamCode] ?? [];
      for (const p of players) {
        let matchedSold =
          (p.officialUuid ? soldByUuid.get(p.officialUuid) : undefined) ??
          soldByNorm.get(p.normalizedName);
        if (!matchedSold && p.officialStatusLabel?.toLowerCase() === 'new') {
          const candidates = auctionOutput.soldResults.filter(
            (sr) =>
              sr.teamCode === team.teamCode &&
              (p.priceCr === null || sr.soldPriceCr === null || Math.abs(sr.soldPriceCr - p.priceCr) <= 0.01) &&
              areLikelySamePlayerName(p.playerName, sr.playerName)
          );
          if (candidates.length === 1) {
            matchedSold = candidates[0];
          }
        }
        const isConfirmedPurchase = Boolean(
          matchedSold && matchedSold.teamCode === team.teamCode
        );
        const membershipType = classifyMembershipFromOfficialStatus(
          p.officialStatusLabel,
          isConfirmedPurchase
        );
        membershipCounts[membershipType]++;

        const shortlistHit = matchShortlistEntry(p.playerName, shortlist.byNormalizedName);
        const stableId = buildStablePlayerId({
          officialUuid: p.officialUuid ?? matchedSold?.officialUuid ?? null,
          playerName: p.playerName,
        });

        const savedPlayer = await upsertPlayerWithSafety(client, {
          id: stableId,
          officialUuid: p.officialUuid ?? matchedSold?.officialUuid ?? null,
          officialCricvizId: matchedSold?.officialCricvizId ?? null,
          playerName: p.playerName,
          normalizedName: p.normalizedName,
          nationality: p.nationality ?? matchedSold?.nationality ?? null,
          playerRole: p.role ?? matchedSold?.role ?? null,
          isOverseas: p.isOverseas ?? matchedSold?.isOverseas ?? null,
          isCapped: p.isCapped ?? matchedSold?.isCapped ?? null,
          age: matchedSold?.age ?? null,
          jerseyNumber: p.jerseyNumber,
          profileUrl: p.profileUrl ?? matchedSold?.profileUrl ?? null,
          shortlistAuctionId: shortlistHit.entry?.auction_id ?? null,
        });

        if (savedPlayer.official_player_uuid) {
          stablePlayerIdByUuid.set(savedPlayer.official_player_uuid, savedPlayer.id);
        }
        stablePlayerIdByNorm.set(savedPlayer.normalized_name, savedPlayer.id);
        const teamList = squadPlayersByTeamForAlias.get(team.teamCode) ?? [];
        teamList.push({
          id: savedPlayer.id,
          name: p.playerName,
          priceCr: p.priceCr,
          officialStatusLabel: p.officialStatusLabel,
        });
        squadPlayersByTeamForAlias.set(team.teamCode, teamList);

        const sourceUrl = p.squadSourceUrl
          ? `${p.auctionSourceUrl} | ${p.squadSourceUrl}`
          : p.auctionSourceUrl;

        await client.megaAuctionSquadMember.upsert({
          where: {
            player_id_team_id: {
              player_id: savedPlayer.id,
              team_id: teamId,
            },
          },
          create: {
            player_id: savedPlayer.id,
            team_id: teamId,
            membership_type: membershipType,
            official_status_label: p.officialStatusLabel,
            price_cr: toDecimalOrNull(p.priceCr),
            price_display: p.priceDisplay,
            is_captain: false,
            is_wicket_keeper: p.role === 'Wicketkeeper',
            source_url: sourceUrl,
            scraped_at: new Date(p.scrapedAt),
          },
          update: {
            membership_type: membershipType,
            official_status_label: p.officialStatusLabel,
            price_cr: toDecimalOrNull(p.priceCr),
            price_display: p.priceDisplay,
            is_wicket_keeper: p.role === 'Wicketkeeper',
            source_url: sourceUrl,
            scraped_at: new Date(p.scrapedAt),
          },
        });
      }
    }

    // Re-verify DB before writing auction results (SOLD + UNSOLD)
    await assertConnectedToMegaAuctionDb(client);
    let soldUpserted = 0;
    for (const sr of auctionOutput.soldResults) {
      const shortlistHit = matchShortlistEntry(sr.playerName, shortlist.byNormalizedName);
      let existingStableId =
        (sr.officialUuid ? stablePlayerIdByUuid.get(sr.officialUuid) : undefined) ??
        stablePlayerIdByNorm.get(sr.normalizedName) ??
        null;
      let aliasSquadMatchName: string | null = null;
      if (!existingStableId && sr.teamCode) {
        const teamSquad = squadPlayersByTeamForAlias.get(sr.teamCode) ?? [];
        const candidates = teamSquad.filter(
          (sp) =>
            sp.officialStatusLabel?.toLowerCase() === 'new' &&
            (sr.soldPriceCr === null || sp.priceCr === null || Math.abs(sr.soldPriceCr - sp.priceCr) <= 0.01) &&
            areLikelySamePlayerName(sr.playerName, sp.name)
        );
        if (candidates.length === 1) {
          existingStableId = candidates[0].id;
          aliasSquadMatchName = candidates[0].name;
          allWarnings.push(
            `Linked sold player "${sr.playerName}" (${sr.teamCode}) to squad player "${candidates[0].name}" via unambiguous same-team alias match.`
          );
        }
      }
      const targetPlayerId =
        existingStableId ?? buildStablePlayerId({ officialUuid: sr.officialUuid, playerName: sr.playerName });

      const savedPlayer = await upsertPlayerWithSafety(client, {
        id: targetPlayerId,
        officialUuid: sr.officialUuid,
        officialCricvizId: sr.officialCricvizId,
        playerName: aliasSquadMatchName ?? sr.playerName,
        normalizedName: normalizePlayerName(aliasSquadMatchName ?? sr.playerName),
        nationality: sr.nationality,
        playerRole: sr.role,
        isOverseas: sr.isOverseas,
        isCapped: sr.isCapped,
        age: sr.age,
        jerseyNumber: null,
        profileUrl: sr.profileUrl,
        shortlistAuctionId: shortlistHit.entry?.auction_id ?? null,
      });

      const winningTeamId = sr.teamCode ? teamIdByCode.get(sr.teamCode) ?? null : null;
      await client.megaAuctionResult.upsert({
        where: {
          player_id_auction_year: {
            player_id: savedPlayer.id,
            auction_year: sr.auctionYear,
          },
        },
        create: {
          player_id: savedPlayer.id,
          auction_status: 'SOLD',
          winning_team_id: winningTeamId,
          previous_team_code: sr.previousTeamCode,
          base_price: toDecimalOrNull(sr.basePriceCr),
          base_price_display: sr.basePriceDisplay,
          sold_price: toDecimalOrNull(sr.soldPriceCr),
          sold_price_display: sr.soldPriceDisplay,
          rtm_used: sr.rtmUsed,
          set_number: sr.setNumber,
          lot_number: sr.lotNumber,
          auction_year: sr.auctionYear,
          source_url: sr.sourceUrl,
          scraped_at: new Date(sr.scrapedAt),
        },
        update: {
          auction_status: 'SOLD',
          winning_team_id: winningTeamId,
          previous_team_code: sr.previousTeamCode,
          base_price: toDecimalOrNull(sr.basePriceCr),
          base_price_display: sr.basePriceDisplay,
          sold_price: toDecimalOrNull(sr.soldPriceCr),
          sold_price_display: sr.soldPriceDisplay,
          rtm_used: sr.rtmUsed,
          set_number: sr.setNumber,
          lot_number: sr.lotNumber,
          source_url: sr.sourceUrl,
          scraped_at: new Date(sr.scrapedAt),
        },
      });
      soldUpserted++;
    }

    let unsoldUpserted = 0;
    for (const ur of auctionOutput.unsoldResults) {
      const norm = normalizePlayerName(ur.playerName);
      const shortlistHit = matchShortlistEntry(ur.playerName, shortlist.byNormalizedName);
      const existingStableId =
        (ur.officialUuid ? stablePlayerIdByUuid.get(ur.officialUuid) : undefined) ??
        stablePlayerIdByNorm.get(norm) ??
        buildStablePlayerId({ officialUuid: ur.officialUuid, playerName: ur.playerName });

      // Skip overwriting a squad player's nationality/profile with sparse unsold row
      const savedPlayer = await upsertPlayerWithSafety(client, {
        id: existingStableId,
        officialUuid: ur.officialUuid,
        officialCricvizId: null,
        playerName: ur.playerName,
        normalizedName: norm,
        nationality: ur.nationality ?? shortlistHit.entry?.country ?? null,
        playerRole: ur.role,
        isOverseas:
          shortlistHit.entry?.country
            ? shortlistHit.entry.country.toLowerCase() !== 'india'
            : ur.isOverseas,
        isCapped: ur.isCapped,
        age: null,
        jerseyNumber: null,
        profileUrl: ur.profileUrl,
        shortlistAuctionId: shortlistHit.entry?.auction_id ?? null,
      });

      await client.megaAuctionResult.upsert({
        where: {
          player_id_auction_year: {
            player_id: savedPlayer.id,
            auction_year: ur.auctionYear,
          },
        },
        create: {
          player_id: savedPlayer.id,
          auction_status: 'UNSOLD',
          winning_team_id: null,
          previous_team_code: null,
          base_price: toDecimalOrNull(ur.basePriceCr),
          base_price_display: ur.basePriceDisplay,
          sold_price: null,
          sold_price_display: null,
          rtm_used: false,
          set_number: null,
          lot_number: null,
          auction_year: ur.auctionYear,
          source_url: ur.sourceUrl,
          scraped_at: new Date(ur.scrapedAt),
        },
        update: {
          auction_status: 'UNSOLD',
          winning_team_id: null,
          base_price: toDecimalOrNull(ur.basePriceCr),
          base_price_display: ur.basePriceDisplay,
          sold_price: null,
          sold_price_display: null,
          source_url: ur.sourceUrl,
          scraped_at: new Date(ur.scrapedAt),
        },
      });
      unsoldUpserted++;
    }

    const counts = await verifyAndCountTables(client);
    const finalStatus = allErrors.length > 0 ? 'COMPLETED_WITH_WARNINGS' : 'COMPLETED';

    await assertConnectedToMegaAuctionDb(client);
    await client.megaAuctionScrapeRun.update({
      where: { id: runRecord.id },
      data: {
        completed_at: new Date(),
        status: finalStatus,
        total_teams: teamsOutput.teams.length,
        total_squad_players: totalSquadRows,
        total_auction_purchases: soldUpserted,
        total_unsold_players: unsoldUpserted,
        errors: allErrors.length > 0 ? allErrors : [],
      },
    });

    console.log('\n=== SCRAPE & DATABASE LOAD COMPLETE ===');
    console.log('Status:', finalStatus);
    console.log('Membership classification breakdown:', membershipCounts);
    console.log('Database table counts (`mega_auction_2027`):', counts);
  } catch (err: any) {
    try {
      await assertConnectedToMegaAuctionDb(client);
      await client.megaAuctionScrapeRun.update({
        where: { id: runRecord.id },
        data: {
          completed_at: new Date(),
          status: 'FAILED',
          errors: [...allErrors, err.message],
        },
      });
    } catch {
      // Do not mask original error
    }
    throw err;
  } finally {
    await disconnectMegaAuctionPrisma();
  }
}

main().catch((err) => {
  console.error(`[MEGA-2027 SCRAPE ERROR] ${err.message}`);
  process.exit(1);
});
