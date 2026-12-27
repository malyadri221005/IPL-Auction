import fs from 'fs';
import path from 'path';
import {
  assertConnectedToMegaAuctionDb,
  disconnectMegaAuctionPrisma,
  getMegaAuctionPrisma,
  verifyAndCountTables,
} from './database';
import { loadOptionalShortlist, normalizePlayerName, parseCsvLine } from './normalize-player';
import { EXPORTS_DIR, OUTPUT_DIR, REPORTS_DIR, ensureDir } from './shared-fetch';

const EXPECTED_TEAM_CODES = ['CSK', 'DC', 'GT', 'KKR', 'LSG', 'MI', 'PBKS', 'RR', 'RCB', 'SRH'];

interface ValidationCheck {
  name: string;
  passed: boolean;
  details: string;
}

function countCsvRows(filePath: string): number {
  if (!fs.existsSync(filePath)) return -1;
  const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return Math.max(0, lines.length - 1);
}

async function main(): Promise<void> {
  const client = getMegaAuctionPrisma();
  try {
    const activeDb = await assertConnectedToMegaAuctionDb(client);
    const tableCounts = await verifyAndCountTables(client);

    const teams = await client.megaAuctionTeam.findMany({
      orderBy: { team_code: 'asc' },
      include: {
        squad_members: { include: { player: true } },
      },
    });
    const auctionResults = await client.megaAuctionResult.findMany({
      include: { player: true, winning_team: true },
    });
    const latestRun = await client.megaAuctionScrapeRun.findFirst({
      orderBy: { started_at: 'desc' },
    });

    const checks: ValidationCheck[] = [];
    const perTeamReport: Array<Record<string, unknown>> = [];

    // 1. All 10 franchises present
    const presentCodes = teams.map((t) => t.team_code).sort();
    const missingTeams = EXPECTED_TEAM_CODES.filter((c) => !presentCodes.includes(c));
    checks.push({
      name: 'all_10_franchises_present',
      passed: missingTeams.length === 0 && teams.length === 10,
      details:
        missingTeams.length === 0
          ? `All 10 franchises present: ${presentCodes.join(', ')}`
          : `Missing franchises: ${missingTeams.join(', ')}`,
    });

    // 2. Non-empty squads & match official counts
    const dupesInSameSquad: string[] = [];
    const teamsPerPlayer = new Map<string, Set<string>>();
    const playerIdByTeam = new Map<string, string[]>();
    const missingSourceUrls: string[] = [];
    const missingNationalities: string[] = [];
    const missingProfileUrls: string[] = [];
    const totalMembership = { RETAINED: 0, AUCTION_PURCHASED: 0, TRADED: 0, UNKNOWN: 0 };
    let countMismatches: string[] = [];
    let boughtMismatches: string[] = [];
    let overseasMismatches: string[] = [];

    for (const team of teams) {
      const seenNorms = new Set<string>();
      let retained = 0;
      let bought = 0;
      let traded = 0;
      let unknown = 0;
      let overseas = 0;
      let capped = 0;

      for (const sm of team.squad_members) {
        if (!sm.source_url || sm.source_url.trim() === '') {
          missingSourceUrls.push(`${team.team_code}:${sm.player.player_name}`);
        }
        if (!sm.player.nationality) {
          missingNationalities.push(`${team.team_code}:${sm.player.player_name}`);
        }
        if (!sm.player.profile_url) {
          missingProfileUrls.push(`${team.team_code}:${sm.player.player_name}`);
        }
        if (seenNorms.has(sm.player.normalized_name)) {
          dupesInSameSquad.push(`${team.team_code}:${sm.player.player_name}`);
        }
        seenNorms.add(sm.player.normalized_name);

        const set = teamsPerPlayer.get(sm.player_id) ?? new Set<string>();
        set.add(team.team_code);
        teamsPerPlayer.set(sm.player_id, set);

        const arr = playerIdByTeam.get(team.team_code) ?? [];
        arr.push(sm.player_id);
        playerIdByTeam.set(team.team_code, arr);

        totalMembership[sm.membership_type]++;
        if (sm.membership_type === 'RETAINED') retained++;
        else if (sm.membership_type === 'AUCTION_PURCHASED') bought++;
        else if (sm.membership_type === 'TRADED') traded++;
        else unknown++;
        if (sm.player.is_overseas) overseas++;
        if (sm.player.is_capped) capped++;
      }

      if (team.official_total_players !== null && team.squad_members.length !== team.official_total_players) {
        countMismatches.push(
          `${team.team_code}: extracted=${team.squad_members.length}, official=${team.official_total_players}`
        );
      }
      if (team.official_players_bought !== null && bought !== team.official_players_bought) {
        boughtMismatches.push(
          `${team.team_code}: auction_purchased=${bought}, official_players_bought=${team.official_players_bought}`
        );
      }
      if (team.official_overseas !== null && overseas !== team.official_overseas) {
        overseasMismatches.push(
          `${team.team_code}: overseas=${overseas}, official_overseas=${team.official_overseas}`
        );
      }

      perTeamReport.push({
        team_code: team.team_code,
        team_name: team.team_name,
        extracted_total: team.squad_members.length,
        official_total: team.official_total_players,
        retained,
        auction_purchased: bought,
        official_players_bought: team.official_players_bought,
        traded,
        unknown,
        overseas,
        official_overseas: team.official_overseas,
        capped,
        official_capped: team.official_capped,
        purse_spent_cr: team.purse_spent_cr ? Number(team.purse_spent_cr) : null,
        purse_remaining_cr: team.purse_remaining_cr ? Number(team.purse_remaining_cr) : null,
      });
    }

    checks.push({
      name: 'all_squads_non_empty_and_match_official_totals',
      passed:
        teams.every((t) => t.squad_members.length > 0) && countMismatches.length === 0,
      details:
        countMismatches.length === 0
          ? `All 10 teams match official squad totals (${teams.reduce((s, t) => s + t.squad_members.length, 0)} total)`
          : `Mismatches: ${countMismatches.join('; ')}`,
    });

    checks.push({
      name: 'no_duplicate_players_within_same_squad',
      passed: dupesInSameSquad.length === 0,
      details:
        dupesInSameSquad.length === 0
          ? 'Zero duplicate player names inside any franchise squad'
          : `Duplicates: ${dupesInSameSquad.join(', ')}`,
    });

    const multiTeamPlayers: string[] = [];
    for (const [pid, tset] of teamsPerPlayer.entries()) {
      if (tset.size > 1) {
        multiTeamPlayers.push(`${pid} -> [${Array.from(tset).join(',')}]`);
      }
    }
    checks.push({
      name: 'no_player_assigned_to_multiple_teams',
      passed: multiTeamPlayers.length === 0,
      details:
        multiTeamPlayers.length === 0
          ? 'Every squad player belongs to exactly 1 franchise'
          : `Multi-team conflicts: ${multiTeamPlayers.join('; ')}`,
    });

    checks.push({
      name: 'auction_purchase_counts_match_official',
      passed: boughtMismatches.length === 0,
      details:
        boughtMismatches.length === 0
          ? `All 10 teams' AUCTION_PURCHASED counts match official playersBought (${totalMembership.AUCTION_PURCHASED} total)`
          : `Mismatches: ${boughtMismatches.join('; ')}`,
    });

    checks.push({
      name: 'overseas_counts_match_official',
      passed: overseasMismatches.length === 0,
      details:
        overseasMismatches.length === 0
          ? 'All 10 teams match official overseas player counts'
          : `Mismatches: ${overseasMismatches.join('; ')}`,
    });

    checks.push({
      name: 'all_squad_records_have_source_urls',
      passed: missingSourceUrls.length === 0,
      details:
        missingSourceUrls.length === 0
          ? '100% of squad records retain official source URLs'
          : `Missing source URLs: ${missingSourceUrls.join(', ')}`,
    });

    // 3. Validate auction results (SOLD vs UNSOLD)
    const soldRows = auctionResults.filter((ar) => ar.auction_status === 'SOLD');
    const unsoldRows = auctionResults.filter((ar) => ar.auction_status === 'UNSOLD');
    const unsoldWithTeam = unsoldRows
      .filter((ar) => ar.winning_team_id !== null)
      .map((ar) => ar.player.player_name);
    const soldPriceConflicts: string[] = [];
    const soldMissingSource: string[] = [];

    for (const sr of soldRows) {
      if (!sr.source_url) soldMissingSource.push(sr.player.player_name);
      if (!sr.winning_team) {
        soldPriceConflicts.push(`${sr.player.player_name}: missing winning team`);
        continue;
      }
      const matchTeam = teams.find((t) => t.id === sr.winning_team_id);
      const sm = matchTeam?.squad_members.find((m) => m.player_id === sr.player_id);
      if (!sm) {
        soldPriceConflicts.push(
          `${sr.player.player_name}: sold to ${sr.winning_team.team_code} but not found in squad`
        );
      } else {
        if (sm.membership_type !== 'AUCTION_PURCHASED') {
          soldPriceConflicts.push(
            `${sr.player.player_name}: sold at auction but membership_type=${sm.membership_type}`
          );
        }
        const sp = sr.sold_price ? Number(sr.sold_price) : null;
        const mp = sm.price_cr ? Number(sm.price_cr) : null;
        if (sp !== null && mp !== null && Math.abs(sp - mp) > 0.01) {
          soldPriceConflicts.push(
            `${sr.player.player_name}: auction sold_price=${sp} vs squad price_cr=${mp}`
          );
        }
      }
    }

    checks.push({
      name: 'unsold_players_never_assigned_to_franchise',
      passed: unsoldWithTeam.length === 0,
      details:
        unsoldWithTeam.length === 0
          ? `All ${unsoldRows.length} UNSOLD players have winning_team_id = NULL`
          : `Unsold assigned to team: ${unsoldWithTeam.join(', ')}`,
    });

    checks.push({
      name: 'sold_records_match_squads_and_prices',
      passed: soldPriceConflicts.length === 0 && soldMissingSource.length === 0,
      details:
        soldPriceConflicts.length === 0 && soldMissingSource.length === 0
          ? `All ${soldRows.length} SOLD records match winning franchise, AUCTION_PURCHASED type, and sold price`
          : `Conflicts: ${soldPriceConflicts.join('; ')} | Missing source: ${soldMissingSource.join(', ')}`,
    });

    // 4. Optional shortlist reconciliation summary
    const shortlist = loadOptionalShortlist();
    let shortlistMatchedSold = 0;
    let shortlistMatchedUnsold = 0;
    let shortlistMatchedSquadNonAuction = 0;
    let shortlistNotInAuctionTables: string[] = [];

    if (shortlist.entries.length > 0) {
      const soldNorms = new Set(soldRows.map((s) => s.player.normalized_name));
      const unsoldNorms = new Set(unsoldRows.map((u) => u.player.normalized_name));
      const squadNorms = new Set(
        teams.flatMap((t) => t.squad_members.map((m) => m.player.normalized_name))
      );
      for (const entry of shortlist.entries) {
        if (soldNorms.has(entry.normalized_name)) {
          shortlistMatchedSold++;
        } else if (unsoldNorms.has(entry.normalized_name)) {
          shortlistMatchedUnsold++;
        } else if (squadNorms.has(entry.normalized_name)) {
          shortlistMatchedSquadNonAuction++;
        } else {
          shortlistNotInAuctionTables.push(`${entry.auction_id}:${entry.name}`);
        }
      }
    }

    // 5. Verify exported CSV files match DB row counts
    const combinedCsvPath = path.join(EXPORTS_DIR, 'combined_squad_players.csv');
    const auctionCsvPath = path.join(EXPORTS_DIR, 'auction_results.csv');
    const combinedCsvCount = countCsvRows(combinedCsvPath);
    const auctionCsvCount = countCsvRows(auctionCsvPath);
    const teamCsvMismatches: string[] = [];
    for (const team of teams) {
      const p = path.join(OUTPUT_DIR, 'teams', `${team.team_code}.csv`);
      const c = countCsvRows(p);
      if (c !== team.squad_members.length) {
        teamCsvMismatches.push(`${team.team_code}: csv=${c}, db=${team.squad_members.length}`);
      }
    }

    // Check CSV source_url column is populated
    let csvEmptySourceUrls = 0;
    if (fs.existsSync(combinedCsvPath)) {
      const lines = fs
        .readFileSync(combinedCsvPath, 'utf-8')
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      const headers = parseCsvLine(lines[0]);
      const srcIdx = headers.indexOf('source_url');
      for (let i = 1; i < lines.length; i++) {
        const vals = parseCsvLine(lines[i]);
        if (!vals[srcIdx] || vals[srcIdx].trim() === '') csvEmptySourceUrls++;
      }
    }

    checks.push({
      name: 'exported_csvs_match_database_counts',
      passed:
        combinedCsvCount === tableCounts.mega_auction_2027_squad_members &&
        auctionCsvCount === tableCounts.mega_auction_2027_auction_results &&
        teamCsvMismatches.length === 0 &&
        csvEmptySourceUrls === 0,
      details:
        `combined_csv=${combinedCsvCount} (db=${tableCounts.mega_auction_2027_squad_members}), ` +
        `auction_csv=${auctionCsvCount} (db=${tableCounts.mega_auction_2027_auction_results}), ` +
        `team_csv_mismatches=${teamCsvMismatches.length}, empty_csv_source_urls=${csvEmptySourceUrls}`,
    });

    // Check for duplicate normalized names across the entire players table (audit info)
    const playersAll = await client.megaAuctionPlayer.findMany();
    const byNormAll = new Map<string, typeof playersAll>();
    for (const pl of playersAll) {
      const arr = byNormAll.get(pl.normalized_name) ?? [];
      arr.push(pl);
      byNormAll.set(pl.normalized_name, arr);
    }
    const duplicateNormalizedPlayers = Array.from(byNormAll.entries())
      .filter(([, arr]) => arr.length > 1)
      .map(([norm, arr]) => ({
        normalized_name: norm,
        count: arr.length,
        ids: arr.map((x) => ({ id: x.id, name: x.player_name, uuid: x.official_player_uuid })),
      }));

    const allPassed = checks.every((c) => c.passed);
    const report = {
      validated_at: new Date().toISOString(),
      database_name: activeDb,
      all_checks_passed: allPassed,
      table_counts: tableCounts,
      unique_squad_players: teamsPerPlayer.size,
      membership_breakdown: totalMembership,
      auction_summary: {
        sold_count: soldRows.length,
        unsold_count: unsoldRows.length,
      },
      missing_nationalities: missingNationalities,
      missing_profile_urls: missingProfileUrls,
      duplicate_normalized_players: duplicateNormalizedPlayers,
      shortlist_reconciliation: shortlist.entries.length
        ? {
            shortlist_path: shortlist.path,
            shortlist_total: shortlist.entries.length,
            matched_sold: shortlistMatchedSold,
            matched_unsold: shortlistMatchedUnsold,
            matched_squad_non_auction: shortlistMatchedSquadNonAuction,
            not_present_in_official_auction_tables_count: shortlistNotInAuctionTables.length,
            not_present_in_official_auction_tables_sample: shortlistNotInAuctionTables.slice(0, 30),
          }
        : null,
      latest_scrape_run: latestRun
        ? {
            id: latestRun.id,
            status: latestRun.status,
            started_at: latestRun.started_at,
            completed_at: latestRun.completed_at,
            errors: latestRun.errors,
          }
        : null,
      per_team: perTeamReport,
      checks,
    };

    ensureDir(REPORTS_DIR);
    const jsonPath = path.join(REPORTS_DIR, 'validation_report.json');
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');

    const mdLines = [
      '# IPL 2027 Mega Auction — Validation Report',
      '',
      `- **Validated at:** ${report.validated_at}`,
      `- **Database:** \`${activeDb}\``,
      `- **Overall status:** ${allPassed ? 'PASS' : 'FAIL'}`,
      `- **Unique squad players:** ${report.unique_squad_players}`,
      `- **Membership breakdown:** Retained=${totalMembership.RETAINED}, Auction Purchased=${totalMembership.AUCTION_PURCHASED}, Traded=${totalMembership.TRADED}, Unknown=${totalMembership.UNKNOWN}`,
      `- **Auction results:** Sold=${soldRows.length}, Unsold=${unsoldRows.length}`,
      '',
      '## Database Table Row Counts',
      '',
      '| Table | Rows |',
      '| --- | ---: |',
      ...Object.entries(tableCounts).map(([t, c]) => `| \`${t}\` | ${c} |`),
      '',
      '## Franchise-wise Squad Audit',
      '',
      '| Code | Franchise | Extracted | Official | Retained | Auction Bought | Official Bought | Traded | Unknown | Overseas | Official OS |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...perTeamReport.map(
        (t) =>
          `| ${t.team_code} | ${t.team_name} | ${t.extracted_total} | ${t.official_total ?? ''} | ${t.retained} | ${t.auction_purchased} | ${t.official_players_bought ?? ''} | ${t.traded} | ${t.unknown} | ${t.overseas} | ${t.official_overseas ?? ''} |`
      ),
      '',
      '## Validation Checks',
      '',
      ...checks.map((c) => `- [${c.passed ? 'x' : ' '}] **${c.name}**: ${c.details}`),
      '',
      '## Data Completeness Notes',
      '',
      `- Missing squad nationalities: ${missingNationalities.length}${missingNationalities.length ? ` (${missingNationalities.join(', ')})` : ''}`,
      `- Missing squad profile URLs: ${missingProfileUrls.length}${missingProfileUrls.length ? ` (${missingProfileUrls.join(', ')})` : ''}`,
      `- Duplicate normalized names in players table: ${duplicateNormalizedPlayers.length}`,
      '',
    ];
    if (report.shortlist_reconciliation) {
      const sr = report.shortlist_reconciliation;
      mdLines.push(
        '## Optional 282-Player Shortlist Reconciliation',
        '',
        `- Shortlist file: \`${sr.shortlist_path}\``,
        `- Total shortlist entries: ${sr.shortlist_total}`,
        `- Matched SOLD on official auction page: ${sr.matched_sold}`,
        `- Matched UNSOLD on official auction page: ${sr.matched_unsold}`,
        `- Present in squad (non-auction): ${sr.matched_squad_non_auction}`,
        `- Not listed in official sold/unsold tables: ${sr.not_present_in_official_auction_tables_count}`,
        ''
      );
    }

    const mdPath = path.join(REPORTS_DIR, 'VALIDATION_REPORT.md');
    fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf-8');

    console.log(`\n=== VALIDATION ${allPassed ? 'PASSED' : 'FAILED'} ===`);
    for (const c of checks) {
      console.log(`  [${c.passed ? 'PASS' : 'FAIL'}] ${c.name}: ${c.details}`);
    }
    console.log(`\nReports written to:\n  - ${jsonPath}\n  - ${mdPath}`);
    if (!allPassed) {
      process.exit(1);
    }
  } finally {
    await disconnectMegaAuctionPrisma();
  }
}

main().catch((err) => {
  console.error(`[MEGA-2027 VALIDATE ERROR] ${err.message}`);
  process.exit(1);
});
