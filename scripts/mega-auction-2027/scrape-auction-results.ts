import {
  OFFICIAL_ORIGIN,
  readSnapshotIfExists,
  runPlaywrightJobs,
  writeSnapshot,
  type PlaywrightJob,
} from './shared-fetch';
import {
  doesSlugMatchName,
  normalizePlayerName,
  normalizeRole,
  normalizeTeamCode,
  parsePriceToCrores,
  parseProfileUrl,
} from './normalize-player';
import type { OfficialSoldPlayerSsr } from './scrape-teams';

export interface ScrapedAuctionResultRecord {
  auctionStatus: 'SOLD' | 'UNSOLD';
  playerName: string;
  normalizedName: string;
  officialUuid: string | null;
  officialCricvizId: string | null;
  profileUrl: string | null;
  teamCode: string | null;
  previousTeamCode: string | null;
  role: string | null;
  nationality: string | null;
  isOverseas: boolean | null;
  isCapped: boolean | null;
  age: number | null;
  basePriceCr: number | null;
  basePriceDisplay: string | null;
  soldPriceCr: number | null;
  soldPriceDisplay: string | null;
  rtmUsed: boolean;
  setNumber: number | null;
  lotNumber: number | null;
  auctionYear: number;
  sourceUrl: string;
  scrapedAt: string;
}

export interface ScrapeAuctionResultsOutput {
  scrapedAt: string;
  soldResults: ScrapedAuctionResultRecord[];
  unsoldResults: ScrapedAuctionResultRecord[];
  slugMismatchWarnings: string[];
  errors: string[];
  fromCacheCount: number;
  fetchedFreshCount: number;
}

interface RawSoldRow {
  rowIndex: number;
  rank: string | null;
  playerName: string;
  profilePath: string | null;
  teamCode: string | null;
  role: string | null;
  isCapped: boolean;
  basePriceDisplay: string | null;
  winningBidDisplay: string | null;
}

interface RawUnsoldRow {
  rowIndex: number;
  rank: string | null;
  playerName: string;
  profilePath: string | null;
  role: string | null;
  isCapped: boolean;
  basePriceDisplay: string | null;
}

export async function scrapeAuctionResults(
  ssrSoldPlayers: OfficialSoldPlayerSsr[],
  options: { force?: boolean; delayMs?: number } = {}
): Promise<ScrapeAuctionResultsOutput> {
  const force = Boolean(options.force);
  const delayMs = options.delayMs ?? 1200;
  const soldUrl = `${OFFICIAL_ORIGIN}/auction/2027/sold`;
  const unsoldUrl = `${OFFICIAL_ORIGIN}/auction/2027/unsold`;
  const errors: string[] = [];
  const slugMismatchWarnings: string[] = [];
  let fromCacheCount = 0;
  let fetchedFreshCount = 0;

  let soldTableRows: RawSoldRow[] | null = null;
  let unsoldTableRows: RawUnsoldRow[] | null = null;

  const jobs: PlaywrightJob[] = [];

  const cachedSold = !force ? readSnapshotIfExists<{ rows: RawSoldRow[] }>('auction_2027_sold_table.json', 24) : null;
  if (cachedSold && Array.isArray(cachedSold.rows) && cachedSold.rows.length > 0) {
    soldTableRows = cachedSold.rows;
    fromCacheCount++;
  } else {
    jobs.push({ key: 'sold', url: soldUrl, mode: 'auction_sold' });
  }

  const cachedUnsold = !force ? readSnapshotIfExists<{ rows: RawUnsoldRow[] }>('auction_2027_unsold_table.json', 24) : null;
  if (cachedUnsold && Array.isArray(cachedUnsold.rows) && cachedUnsold.rows.length > 0) {
    unsoldTableRows = cachedUnsold.rows;
    fromCacheCount++;
  } else {
    jobs.push({ key: 'unsold', url: unsoldUrl, mode: 'auction_unsold' });
  }

  if (jobs.length > 0) {
    console.log(`[SCRAPE] Rendering ${jobs.length} official auction result page(s) with Playwright...`);
    const results = runPlaywrightJobs(jobs, { delayMs });
    for (const res of results) {
      if (!res.ok || !res.data) {
        errors.push(`Failed to render ${res.url}: ${res.error ?? 'Unknown error'}`);
        continue;
      }
      fetchedFreshCount++;
      if (res.key === 'sold') {
        soldTableRows = (res.data.rows ?? []) as RawSoldRow[];
        writeSnapshot('auction_2027_sold_table.json', { url: res.url, ...res.data });
      } else if (res.key === 'unsold') {
        unsoldTableRows = (res.data.rows ?? []) as RawUnsoldRow[];
        writeSnapshot('auction_2027_unsold_table.json', { url: res.url, ...res.data });
      }
    }
  }

  const scrapedAt = new Date().toISOString();

  // Build SOLD records primarily from official SSR initialData.soldPlayers and cross-check DOM table
  const soldResults: ScrapedAuctionResultRecord[] = [];
  const ssrByNorm = new Map<string, OfficialSoldPlayerSsr>();
  for (const sp of ssrSoldPlayers) {
    ssrByNorm.set(normalizePlayerName(sp.displayName), sp);
    soldResults.push({
      auctionStatus: 'SOLD',
      playerName: sp.displayName,
      normalizedName: normalizePlayerName(sp.displayName),
      officialUuid: sp.officialUuid,
      officialCricvizId: sp.cricvizId,
      profileUrl: sp.profileUrl,
      teamCode: sp.teamCode,
      previousTeamCode: sp.previousTeamCode,
      role: sp.role,
      nationality: sp.nationality,
      isOverseas: sp.isOverseas,
      isCapped: sp.capped,
      age: sp.age,
      basePriceCr: sp.basePriceCr,
      basePriceDisplay: sp.basePriceDisplay,
      soldPriceCr: sp.winningBidCr,
      soldPriceDisplay: sp.winningBidDisplay,
      rtmUsed: sp.rtmUsed,
      setNumber: sp.setNumber,
      lotNumber: sp.lotNumber,
      auctionYear: 2027,
      sourceUrl: soldUrl,
      scrapedAt,
    });
  }

  // Cross-check rendered SOLD table against SSR soldPlayers
  if (soldTableRows) {
    if (soldTableRows.length !== ssrSoldPlayers.length) {
      errors.push(
        `Sold count mismatch: SSR initialData has ${ssrSoldPlayers.length}, rendered table has ${soldTableRows.length}`
      );
    }
    for (const row of soldTableRows) {
      const norm = normalizePlayerName(row.playerName);
      const ssr = ssrByNorm.get(norm);
      if (!ssr) {
        errors.push(`Player "${row.playerName}" found in rendered /sold table but missing in SSR soldPlayers`);
        continue;
      }
      const domTeam = normalizeTeamCode(row.teamCode);
      if (domTeam && ssr.teamCode && domTeam !== ssr.teamCode) {
        errors.push(
          `Team mismatch for sold player "${row.playerName}": SSR=${ssr.teamCode}, DOM=${domTeam}`
        );
      }
      const domBid = parsePriceToCrores(row.winningBidDisplay);
      if (domBid !== null && ssr.winningBidCr !== null && Math.abs(domBid - ssr.winningBidCr) > 0.01) {
        errors.push(
          `Winning bid mismatch for sold player "${row.playerName}": SSR=${ssr.winningBidCr}, DOM=${domBid}`
        );
      }
    }
  }

  // Build UNSOLD records strictly from official /auction/2027/unsold table
  const unsoldResults: ScrapedAuctionResultRecord[] = [];
  if (unsoldTableRows) {
    for (const row of unsoldTableRows) {
      if (!row.playerName || !row.playerName.trim()) {
        errors.push(`Empty player name in /unsold table row #${row.rowIndex}`);
        continue;
      }
      const parsed = parseProfileUrl(row.profilePath);
      let validUuid: string | null = null;
      let validProfileUrl: string | null = null;
      if (parsed.profileUrl) {
        if (doesSlugMatchName(row.playerName, parsed.slug)) {
          validUuid = parsed.uuid;
          validProfileUrl = parsed.profileUrl;
        } else {
          slugMismatchWarnings.push(
            `Ignored mismatched profile URL on official /unsold row "${row.playerName}": ${parsed.profileUrl}`
          );
        }
      }
      unsoldResults.push({
        auctionStatus: 'UNSOLD',
        playerName: row.playerName.trim(),
        normalizedName: normalizePlayerName(row.playerName),
        officialUuid: validUuid,
        officialCricvizId: null,
        profileUrl: validProfileUrl,
        teamCode: null, // NEVER assign unsold players to a franchise
        previousTeamCode: null,
        role: normalizeRole(row.role),
        nationality: null,
        isOverseas: null,
        isCapped: row.isCapped,
        age: null,
        basePriceCr: parsePriceToCrores(row.basePriceDisplay),
        basePriceDisplay: row.basePriceDisplay ? row.basePriceDisplay.trim() : null,
        soldPriceCr: null,
        soldPriceDisplay: null,
        rtmUsed: false,
        setNumber: null,
        lotNumber: null,
        auctionYear: 2027,
        sourceUrl: unsoldUrl,
        scrapedAt,
      });
    }
  }

  return {
    scrapedAt,
    soldResults,
    unsoldResults,
    slugMismatchWarnings,
    errors,
    fromCacheCount,
    fetchedFreshCount,
  };
}
