import fs from 'fs';
import path from 'path';
import {
  OFFICIAL_ORIGIN,
  SNAPSHOT_DIR,
  ensureDir,
  extractJsonObjectAt,
  extractNextFChunks,
  fetchHtmlWithRetry,
  readSnapshotIfExists,
  runPlaywrightJobs,
  sleep,
  writeSnapshot,
  writeTextSnapshot,
  type PlaywrightJob,
} from './shared-fetch';
import {
  areLikelySamePlayerName,
  doesSlugMatchName,
  normalizePlayerName,
  normalizeRole,
  normalizeTeamCode,
  parsePriceToCrores,
  parseProfileUrl,
} from './normalize-player';

export interface OfficialAuctionTeamMeta {
  teamCode: string;
  teamName: string;
  officialTeamUrl: string;
  auctionTeamUrl: string;
  officialTotalPlayers: number | null;
  officialPlayersBought: number | null;
  officialCapped: number | null;
  officialUncapped: number | null;
  officialOverseas: number | null;
  purseTotalCr: number | null;
  purseSpentCr: number | null;
  retainedSpentCr: number | null;
  purseRemainingCr: number | null;
}

export interface OfficialSoldPlayerSsr {
  id: string;
  cricvizId: string | null;
  displayName: string;
  nationality: string | null;
  isOverseas: boolean;
  role: string | null;
  capped: boolean | null;
  basePriceCr: number | null;
  basePriceDisplay: string | null;
  winningBidCr: number | null;
  winningBidDisplay: string | null;
  status: string;
  squadStatus: string | null;
  rtmUsed: boolean;
  teamCode: string | null;
  previousTeamCode: string | null;
  age: number | null;
  setNumber: number | null;
  lotNumber: number | null;
  profileUrl: string | null;
  officialUuid: string | null;
}

export interface ScrapedTeamSquadPlayer {
  teamCode: string;
  teamName: string;
  playerName: string;
  normalizedName: string;
  officialUuid: string | null;
  profileUrl: string | null;
  role: string | null;
  nationality: string | null;
  isOverseas: boolean | null;
  isCapped: boolean | null;
  jerseyNumber: string | null;
  officialStatusLabel: string | null;
  priceCr: number | null;
  priceDisplay: string | null;
  flagBgPosition: string | null;
  auctionSourceUrl: string;
  squadSourceUrl: string | null;
  scrapedAt: string;
}

export interface ScrapeTeamsOutput {
  scrapedAt: string;
  teams: OfficialAuctionTeamMeta[];
  ssrSoldPlayers: OfficialSoldPlayerSsr[];
  squadPlayersByTeam: Record<string, ScrapedTeamSquadPlayer[]>;
  flagPositionNationalityMap: Record<string, string>;
  errors: string[];
  sourceMetadata: {
    auctionTeamsUrl: string;
    officialTeamsUrl: string;
    auctionLastUpdatedAt: string | null;
    auctionVenue: string | null;
    auctionDate: string | null;
    auctionStatus: string | null;
    discoveredTeamUrls: string[];
    fromCacheCount: number;
    fetchedFreshCount: number;
  };
}

interface RawAuctionTeamTableRow {
  rowIndex: number;
  rank: string | null;
  playerName: string;
  profilePath: string | null;
  status: string | null;
  role: string | null;
  isCapped: boolean;
  cappedLabelPresent: boolean;
  priceDisplay: string | null;
}

interface RawSquadCard {
  index: number;
  name: string;
  jerseyNumber: string | null;
  isOverseas: boolean;
  flagBgPosition: string | null;
  profilePath: string | null;
}

export function parseAuctionTeamsInitialData(html: string): {
  details: any;
  teams: any[];
  soldPlayers: any[];
} {
  const chunks = extractNextFChunks(html);
  for (const chunk of chunks) {
    if (chunk.includes('"initialData"') && chunk.includes('"soldPlayers"')) {
      const idx = chunk.indexOf('{"activeTab"');
      if (idx !== -1) {
        const parsed = extractJsonObjectAt(chunk, idx) as any;
        const init = parsed?.initialData;
        if (init && Array.isArray(init.teams) && Array.isArray(init.soldPlayers)) {
          return {
            details: init.details ?? {},
            teams: init.teams,
            soldPlayers: init.soldPlayers,
          };
        }
      }
    }
  }
  throw new Error('Could not locate official RSC initialData payload in /auction/2027/teams HTML.');
}

function discoverOfficialTeamUrls(teamsHtml: string): string[] {
  const matches = new Set<string>();
  const regex = /(?:https:\/\/www\.iplt20\.com)?(\/teams\/[a-z0-9-]+)(?=["'?/#\s])/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(teamsHtml)) !== null) {
    const slug = m[1].toLowerCase();
    // Skip any subpages like /teams/something/news
    if (slug.split('/').length === 3) {
      matches.add(`${OFFICIAL_ORIGIN}${slug}`);
    }
  }
  return Array.from(matches).sort();
}

function teamSlugFromName(teamName: string): string {
  return teamName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function scrapeTeamsAndSquads(options: {
  force?: boolean;
  delayMs?: number;
} = {}): Promise<ScrapeTeamsOutput> {
  const force = Boolean(options.force);
  const delayMs = options.delayMs ?? 1200;
  const errors: string[] = [];
  let fromCacheCount = 0;
  let fetchedFreshCount = 0;
  ensureDir(SNAPSHOT_DIR);

  const auctionTeamsUrl = `${OFFICIAL_ORIGIN}/auction/2027/teams`;
  const officialTeamsUrl = `${OFFICIAL_ORIGIN}/teams`;

  // 1. Fetch & snapshot /teams to discover official franchise URLs
  let teamsHtml: string;
  const teamsHtmlPath = path.join(SNAPSHOT_DIR, 'official_teams.html');
  if (!force && fs.existsSync(teamsHtmlPath)) {
    teamsHtml = fs.readFileSync(teamsHtmlPath, 'utf-8');
    fromCacheCount++;
  } else {
    console.log(`[SCRAPE] Fetching ${officialTeamsUrl}`);
    teamsHtml = await fetchHtmlWithRetry(officialTeamsUrl);
    writeTextSnapshot('official_teams.html', teamsHtml);
    fetchedFreshCount++;
    await sleep(delayMs);
  }
  const discoveredTeamUrls = discoverOfficialTeamUrls(teamsHtml);
  if (discoveredTeamUrls.length !== 10) {
    errors.push(`Expected 10 franchise URLs on ${officialTeamsUrl}, found ${discoveredTeamUrls.length}`);
  }

  // 2. Fetch & snapshot /auction/2027/teams for official SSR initialData
  let auctionTeamsHtml: string;
  const auctionTeamsHtmlPath = path.join(SNAPSHOT_DIR, 'auction_2027_teams.html');
  if (!force && fs.existsSync(auctionTeamsHtmlPath)) {
    auctionTeamsHtml = fs.readFileSync(auctionTeamsHtmlPath, 'utf-8');
    fromCacheCount++;
  } else {
    console.log(`[SCRAPE] Fetching ${auctionTeamsUrl}`);
    auctionTeamsHtml = await fetchHtmlWithRetry(auctionTeamsUrl);
    writeTextSnapshot('auction_2027_teams.html', auctionTeamsHtml);
    fetchedFreshCount++;
    await sleep(delayMs);
  }

  const { details, teams: rawTeams, soldPlayers: rawSoldPlayers } =
    parseAuctionTeamsInitialData(auctionTeamsHtml);

  const teams: OfficialAuctionTeamMeta[] = rawTeams.map((t: any) => {
    const code = normalizeTeamCode(t.shortName) ?? String(t.shortName).toUpperCase();
    const expectedSlug = teamSlugFromName(String(t.name));
    const matchedUrl =
      discoveredTeamUrls.find((u) => u.endsWith(`/teams/${expectedSlug}`)) ??
      `${OFFICIAL_ORIGIN}/teams/${expectedSlug}`;
    return {
      teamCode: code,
      teamName: String(t.name).trim(),
      officialTeamUrl: matchedUrl,
      auctionTeamUrl: `${OFFICIAL_ORIGIN}/auction/2027/teams?team=${code}`,
      officialTotalPlayers: typeof t.totalPlayers === 'number' ? t.totalPlayers : null,
      officialPlayersBought: typeof t.playersBought === 'number' ? t.playersBought : null,
      officialCapped: typeof t.capped === 'number' ? t.capped : null,
      officialUncapped: typeof t.uncapped === 'number' ? t.uncapped : null,
      officialOverseas: typeof t.overseas === 'number' ? t.overseas : null,
      purseTotalCr: typeof t.purseTotal === 'number' ? Number(t.purseTotal.toFixed(2)) : null,
      purseSpentCr: typeof t.purseSpent === 'number' ? Number(t.purseSpent.toFixed(2)) : null,
      retainedSpentCr: typeof t.retainedSpent === 'number' ? Number(t.retainedSpent.toFixed(2)) : null,
      purseRemainingCr: typeof t.purseRemaining === 'number' ? Number(t.purseRemaining.toFixed(2)) : null,
    };
  });

  const ssrSoldPlayers: OfficialSoldPlayerSsr[] = rawSoldPlayers.map((p: any) => {
    const parsedProfile = parseProfileUrl(p.profilePath);
    const validProfile = doesSlugMatchName(String(p.displayName), parsedProfile.slug);
    if (parsedProfile.profileUrl && !validProfile) {
      errors.push(
        `Profile URL slug mismatch on SSR soldPlayer "${p.displayName}": ${parsedProfile.profileUrl}`
      );
    }
    return {
      id: String(p.id),
      cricvizId: p.cricvizId ? String(p.cricvizId) : null,
      displayName: String(p.displayName).trim(),
      nationality: p.nationality ? String(p.nationality).trim() : null,
      isOverseas: Boolean(p.isOverseas),
      role: normalizeRole(p.role),
      capped: typeof p.capped === 'boolean' ? p.capped : null,
      basePriceCr: typeof p.basePrice === 'number' ? Number(p.basePrice.toFixed(2)) : parsePriceToCrores(p.basePriceDisplay),
      basePriceDisplay: p.basePriceDisplay ? String(p.basePriceDisplay).trim() : null,
      winningBidCr: typeof p.winningBid === 'number' ? Number(p.winningBid.toFixed(2)) : parsePriceToCrores(p.winningBidDisplay),
      winningBidDisplay: p.winningBidDisplay ? String(p.winningBidDisplay).trim() : null,
      status: String(p.status ?? 'sold').trim().toLowerCase(),
      squadStatus: p.squadStatus ? String(p.squadStatus).trim().toLowerCase() : null,
      rtmUsed: Boolean(p.rtmUsed),
      teamCode: normalizeTeamCode(p.soldTeam?.shortName ?? p.team?.shortName),
      previousTeamCode: normalizeTeamCode(p.previousTeam?.shortName),
      age: typeof p.age === 'number' ? p.age : null,
      setNumber: typeof p.setNo === 'number' ? p.setNo : typeof p.setNumber === 'number' ? p.setNumber : null,
      lotNumber: typeof p.lotNo === 'number' ? p.lotNo : typeof p.serialNo === 'number' ? p.serialNo : null,
      profileUrl: validProfile ? parsedProfile.profileUrl : null,
      officialUuid: validProfile ? parsedProfile.uuid : null,
    };
  });

  writeSnapshot('auction_2027_teams_ssr.json', { details, teams, ssrSoldPlayers });

  // 3. Render each team's auction table and official squad page via Playwright (resumable!)
  const jobs: PlaywrightJob[] = [];
  const auctionRowsByTeam: Record<string, RawAuctionTeamTableRow[]> = {};
  const squadCardsByTeam: Record<string, RawSquadCard[]> = {};

  for (const team of teams) {
    const aucSnapName = `auction_team_${team.teamCode}.json`;
    const cachedAuc = !force ? readSnapshotIfExists<{ rows: RawAuctionTeamTableRow[] }>(aucSnapName, 24) : null;
    if (cachedAuc && Array.isArray(cachedAuc.rows) && cachedAuc.rows.length > 0) {
      auctionRowsByTeam[team.teamCode] = cachedAuc.rows;
      fromCacheCount++;
    } else {
      jobs.push({
        key: `auction:${team.teamCode}`,
        url: team.auctionTeamUrl,
        mode: 'auction_team',
      });
    }

    const squadSnapName = `team_squad_${team.teamCode}.json`;
    const cachedSquad = !force ? readSnapshotIfExists<{ cards: RawSquadCard[] }>(squadSnapName, 24) : null;
    if (cachedSquad && Array.isArray(cachedSquad.cards) && cachedSquad.cards.length > 0) {
      squadCardsByTeam[team.teamCode] = cachedSquad.cards;
      fromCacheCount++;
    } else {
      jobs.push({
        key: `squad:${team.teamCode}`,
        url: `${team.officialTeamUrl}/squad`,
        mode: 'team_squad',
      });
    }
  }

  if (jobs.length > 0) {
    console.log(`[SCRAPE] Rendering ${jobs.length} official team/squad pages with Playwright...`);
    const results = runPlaywrightJobs(jobs, { delayMs });
    for (const res of results) {
      const [kind, code] = res.key.split(':');
      if (!res.ok || !res.data) {
        errors.push(`Failed to render ${res.url}: ${res.error ?? 'Unknown error'}`);
        continue;
      }
      fetchedFreshCount++;
      if (kind === 'auction') {
        const rows = (res.data.rows ?? []) as RawAuctionTeamTableRow[];
        if (rows.length === 0) {
          errors.push(`Auction team table returned 0 rows for ${code} (${res.url})`);
        } else {
          auctionRowsByTeam[code] = rows;
          writeSnapshot(`auction_team_${code}.json`, { url: res.url, ...res.data });
        }
      } else if (kind === 'squad') {
        const cards = (res.data.cards ?? []) as RawSquadCard[];
        if (cards.length === 0) {
          errors.push(`Team squad page returned 0 cards for ${code} (${res.url})`);
        } else {
          squadCardsByTeam[code] = cards;
          writeSnapshot(`team_squad_${code}.json`, { url: res.url, ...res.data });
        }
      }
    }
  }

  // 4. Build verified flag-position -> nationality map using official soldPlayers first
  const soldByNormName = new Map<string, OfficialSoldPlayerSsr>();
  const soldByUuid = new Map<string, OfficialSoldPlayerSsr>();
  for (const sp of ssrSoldPlayers) {
    soldByNormName.set(normalizePlayerName(sp.displayName), sp);
    if (sp.officialUuid) soldByUuid.set(sp.officialUuid, sp);
  }

  const flagVotes = new Map<string, Map<string, number>>();
  const sampleProfileByFlag = new Map<string, { url: string; name: string }>();

  for (const team of teams) {
    const cards = squadCardsByTeam[team.teamCode] ?? [];
    for (const card of cards) {
      if (!card.flagBgPosition) continue;
      const parsedProfile = parseProfileUrl(card.profilePath);
      const valid = doesSlugMatchName(card.name, parsedProfile.slug);
      if (valid && parsedProfile.profileUrl && !sampleProfileByFlag.has(card.flagBgPosition)) {
        sampleProfileByFlag.set(card.flagBgPosition, {
          url: parsedProfile.profileUrl,
          name: card.name,
        });
      }
      if (!card.isOverseas) {
        // Verified domestic Indian players carry India flag sprite
        const m = flagVotes.get(card.flagBgPosition) ?? new Map<string, number>();
        m.set('India', (m.get('India') ?? 0) + 1);
        flagVotes.set(card.flagBgPosition, m);
        continue;
      }
      const sp =
        (valid && parsedProfile.uuid ? soldByUuid.get(parsedProfile.uuid) : undefined) ??
        soldByNormName.get(normalizePlayerName(card.name));
      if (sp?.nationality) {
        const m = flagVotes.get(card.flagBgPosition) ?? new Map<string, number>();
        m.set(sp.nationality, (m.get(sp.nationality) ?? 0) + 1);
        flagVotes.set(card.flagBgPosition, m);
      }
    }
  }

  const flagPositionNationalityMap: Record<string, string> = {};
  const unresolvedFlags: string[] = [];
  for (const [pos, votes] of flagVotes.entries()) {
    const sorted = Array.from(votes.entries()).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 0) {
      flagPositionNationalityMap[pos] = sorted[0][0];
    }
  }
  for (const [pos] of sampleProfileByFlag.entries()) {
    if (!flagPositionNationalityMap[pos]) {
      unresolvedFlags.push(pos);
    }
  }

  // If any flag sprite position is still unresolved, verify via 1 official player profile page
  const cachedFlagMap = !force
    ? readSnapshotIfExists<Record<string, string>>('flag_nationality_map.json', 24)
    : null;
  if (cachedFlagMap) {
    for (const [k, v] of Object.entries(cachedFlagMap)) {
      if (!flagPositionNationalityMap[k]) flagPositionNationalityMap[k] = v;
    }
  }

  const stillUnresolved = unresolvedFlags.filter((pos) => !flagPositionNationalityMap[pos]);
  if (stillUnresolved.length > 0) {
    const profileJobs: PlaywrightJob[] = [];
    for (const pos of stillUnresolved) {
      const sample = sampleProfileByFlag.get(pos);
      if (sample) {
        profileJobs.push({ key: pos, url: sample.url, mode: 'player_profile' });
      }
    }
    if (profileJobs.length > 0) {
      console.log(`[SCRAPE] Resolving ${profileJobs.length} unmapped country flag(s) via official player profiles...`);
      const profResults = runPlaywrightJobs(profileJobs, { delayMs });
      for (const r of profResults) {
        if (r.ok && r.data) {
          const nat = r.data.nationalityText || r.data.ssrCountry || null;
          if (nat && typeof nat === 'string' && nat.length < 40) {
            flagPositionNationalityMap[r.key] = nat.trim();
          } else {
            errors.push(`Could not determine nationality for flag position "${r.key}" from ${r.url}`);
          }
        } else {
          errors.push(`Failed profile lookup for flag "${r.key}": ${r.error ?? 'Unknown'}`);
        }
      }
    }
  }
  writeSnapshot('flag_nationality_map.json', flagPositionNationalityMap);

  // 5. Merge auction team table + official squad card data cleanly per franchise
  const scrapedAt = new Date().toISOString();
  const squadPlayersByTeam: Record<string, ScrapedTeamSquadPlayer[]> = {};

  for (const team of teams) {
    const aucRows = auctionRowsByTeam[team.teamCode] ?? [];
    const cards = squadCardsByTeam[team.teamCode] ?? [];

    const cardByUuid = new Map<string, RawSquadCard>();
    const cardByNorm = new Map<string, RawSquadCard>();
    for (const card of cards) {
      const parsed = parseProfileUrl(card.profilePath);
      const valid = doesSlugMatchName(card.name, parsed.slug);
      if (valid && parsed.uuid) cardByUuid.set(parsed.uuid, card);
      cardByNorm.set(normalizePlayerName(card.name), card);
    }

    const merged: ScrapedTeamSquadPlayer[] = [];
    const matchedCardNorms = new Set<string>();

    // First pass: exact UUID or normalized name match between auction table and /squad cards
    const rowCardMatches = new Array<RawSquadCard | undefined>(aucRows.length).fill(undefined);
    for (let i = 0; i < aucRows.length; i++) {
      const row = aucRows[i];
      if (!row.playerName || !row.playerName.trim()) continue;
      const normName = normalizePlayerName(row.playerName);
      const aucParsed = parseProfileUrl(row.profilePath);
      const aucValid = doesSlugMatchName(row.playerName, aucParsed.slug);
      const card =
        (aucValid && aucParsed.uuid ? cardByUuid.get(aucParsed.uuid) : undefined) ??
        cardByNorm.get(normName);
      if (card) {
        rowCardMatches[i] = card;
        matchedCardNorms.add(normalizePlayerName(card.name));
      }
    }

    // Second pass: unambiguous 1-to-1 same-team alias match for minor official name variants
    const unmatchedCardList = cards.filter((c) => !matchedCardNorms.has(normalizePlayerName(c.name)));
    for (let i = 0; i < aucRows.length; i++) {
      if (rowCardMatches[i]) continue;
      const row = aucRows[i];
      if (!row.playerName || !row.playerName.trim()) continue;
      const candidates = unmatchedCardList.filter(
        (c) =>
          !matchedCardNorms.has(normalizePlayerName(c.name)) &&
          areLikelySamePlayerName(row.playerName, c.name)
      );
      if (candidates.length === 1) {
        rowCardMatches[i] = candidates[0];
        matchedCardNorms.add(normalizePlayerName(candidates[0].name));
        console.log(
          `[ALIAS MATCH] ${team.teamCode}: auction="${row.playerName}" <-> squad="${candidates[0].name}"`
        );
      }
    }

    for (let i = 0; i < aucRows.length; i++) {
      const row = aucRows[i];
      if (!row.playerName || !row.playerName.trim()) {
        errors.push(`Empty player name in ${team.teamCode} auction table row #${row.rowIndex}`);
        continue;
      }
      const normName = normalizePlayerName(row.playerName);
      const aucParsed = parseProfileUrl(row.profilePath);
      const aucValid = doesSlugMatchName(row.playerName, aucParsed.slug);
      if (aucParsed.profileUrl && !aucValid) {
        errors.push(`Slug mismatch on ${team.teamCode} auction row "${row.playerName}": ${aucParsed.profileUrl}`);
      }

      const card = rowCardMatches[i];

      let cardParsed = { profileUrl: null as string | null, uuid: null as string | null, slug: null as string | null };
      if (card) {
        cardParsed = parseProfileUrl(card.profilePath);
        if (cardParsed.profileUrl && !doesSlugMatchName(card.name, cardParsed.slug)) {
          errors.push(`Slug mismatch on ${team.teamCode} squad card "${card.name}": ${cardParsed.profileUrl}`);
          cardParsed = { profileUrl: null, uuid: null, slug: null };
        }
      }

      const officialUuid = (aucValid ? aucParsed.uuid : null) ?? cardParsed.uuid ?? null;
      const profileUrl = (aucValid ? aucParsed.profileUrl : null) ?? cardParsed.profileUrl ?? null;

      let sp =
        (officialUuid ? soldByUuid.get(officialUuid) : undefined) ??
        soldByNormName.get(normName);
      if (!sp && row.status?.trim().toLowerCase() === 'new') {
        const rowPrice = parsePriceToCrores(row.priceDisplay);
        const candidates = ssrSoldPlayers.filter(
          (cand) =>
            cand.teamCode === team.teamCode &&
            (rowPrice === null || cand.winningBidCr === null || Math.abs(cand.winningBidCr - rowPrice) <= 0.01) &&
            areLikelySamePlayerName(row.playerName, cand.displayName)
        );
        if (candidates.length === 1) {
          sp = candidates[0];
          console.log(
            `[ALIAS MATCH] ${team.teamCode}: auction="${row.playerName}" <-> sold="${sp.displayName}" (${sp.winningBidDisplay})`
          );
        }
      }

      const isOverseas =
        card !== undefined
          ? card.isOverseas
          : sp !== undefined
            ? sp.isOverseas
            : null;

      let nationality: string | null = sp?.nationality ?? null;
      if (!nationality && card?.flagBgPosition) {
        nationality = flagPositionNationalityMap[card.flagBgPosition] ?? null;
      }
      if (!nationality && isOverseas === false) {
        nationality = 'India';
      }

      merged.push({
        teamCode: team.teamCode,
        teamName: team.teamName,
        playerName: row.playerName.trim(),
        normalizedName: normName,
        officialUuid: officialUuid ?? sp?.officialUuid ?? null,
        profileUrl: profileUrl ?? sp?.profileUrl ?? null,
        role: normalizeRole(row.role) ?? sp?.role ?? null,
        nationality,
        isOverseas,
        isCapped: typeof row.isCapped === 'boolean' ? row.isCapped : sp?.capped ?? null,
        jerseyNumber: card?.jerseyNumber ?? null,
        officialStatusLabel: row.status ? row.status.trim() : null,
        priceCr: parsePriceToCrores(row.priceDisplay),
        priceDisplay: row.priceDisplay ? row.priceDisplay.trim() : null,
        flagBgPosition: card?.flagBgPosition ?? null,
        auctionSourceUrl: team.auctionTeamUrl,
        squadSourceUrl: card ? `${team.officialTeamUrl}/squad` : null,
        scrapedAt,
      });
    }

    // Warn (and keep!) if any player exists on the official squad page but not on the auction table
    for (const card of cards) {
      const norm = normalizePlayerName(card.name);
      if (!matchedCardNorms.has(norm)) {
        errors.push(
          `Player "${card.name}" appeared on ${team.teamCode} /squad page but not on auction table (${team.auctionTeamUrl})`
        );
      }
    }

    squadPlayersByTeam[team.teamCode] = merged;
  }

  return {
    scrapedAt,
    teams,
    ssrSoldPlayers,
    squadPlayersByTeam,
    flagPositionNationalityMap,
    errors,
    sourceMetadata: {
      auctionTeamsUrl,
      officialTeamsUrl,
      auctionLastUpdatedAt: details?.lastUpdatedAt ?? null,
      auctionVenue: details?.venue ?? null,
      auctionDate: details?.auctionDate ?? null,
      auctionStatus: details?.status ?? null,
      discoveredTeamUrls,
      fromCacheCount,
      fetchedFreshCount,
    },
  };
}
