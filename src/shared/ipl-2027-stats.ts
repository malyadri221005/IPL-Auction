/**
 * Authoritative IPL 2027 (2026 Season) Multi-Competition & Last-Tournament Statistics Registry.
 *
 * Backed by IPL_2027_VERIFIED_DATASET_V2_2 (NULL-safe aggregation, strict verification labels)
 * and processed by scripts/integrate_ipl_2027_v2_2.py into ipl-2027-stats-registry-v2-2.json.
 */

import rawRegistry from './ipl-2027-stats-registry-v2-2.json';
import {
  Ipl2027CompetitionStats,
  Ipl2027LastTournamentInfo,
  Ipl2027Overall2026Stats,
  Ipl2027PlayerStatsRecord,
  Player,
} from './types';

interface Ipl2027RegistryFile {
  metadata: {
    dataset_version: string;
    schema_version?: string;
    generated_utc?: string;
    source_zip: string;
    source_zip_sha256: string;
    strict_verified_coverage_pct?: number;
    combined_verified_or_high_coverage_pct?: number;
    coverage_summary: Record<string, number>;
  };
  players: Record<string, Ipl2027PlayerStatsRecord>;
}

const REGISTRY = rawRegistry as unknown as Ipl2027RegistryFile;

export const IPL_2027_STATS_METADATA = REGISTRY.metadata;
export const IPL_2027_STATS_BY_MINI_ID: Record<string, Ipl2027PlayerStatsRecord> = REGISTRY.players;

const byAuctionId = new Map<string, Ipl2027PlayerStatsRecord>();
const byNormName = new Map<string, Ipl2027PlayerStatsRecord>();

function normalizeNameKey(name: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

for (const rec of Object.values(IPL_2027_STATS_BY_MINI_ID)) {
  byAuctionId.set(rec.auction_id.toUpperCase(), rec);
  const norm = normalizeNameKey(rec.name);
  if (norm && !byNormName.has(norm)) {
    byNormName.set(norm, rec);
  }
}

function isPklPlayerObject(
  playerOrId: Player | string | { id?: string; name?: string; player_name?: string; role?: string }
): boolean {
  if (typeof playerOrId === 'string') {
    const s = playerOrId.trim().toLowerCase();
    return s.startsWith('k-') || s.startsWith('pkl-');
  }
  const id = (playerOrId.id || '').toLowerCase();
  if (id.startsWith('k-') || id.startsWith('pkl-')) return true;
  const role = ((playerOrId as any).role || '').trim();
  return ['Raider', 'Defender', 'RAID', 'DEF'].includes(role);
}

/**
 * Resolves an IPL 2027 player statistics record by `mini2027-XXX`, `AXXX`, or canonical name.
 * Returns `undefined` for PKL players or players not in the 282-player IPL 2027 dataset.
 */
export function getIpl2027PlayerRecord(
  playerOrIdentifier?:
    | Player
    | string
    | { id?: string; name?: string; player_name?: string; role?: string }
    | null
): Ipl2027PlayerStatsRecord | undefined {
  if (!playerOrIdentifier) return undefined;
  if (isPklPlayerObject(playerOrIdentifier)) return undefined;

  if (typeof playerOrIdentifier === 'string') {
    const raw = playerOrIdentifier.trim();
    if (!raw) return undefined;
    if (IPL_2027_STATS_BY_MINI_ID[raw]) return IPL_2027_STATS_BY_MINI_ID[raw];
    const upper = raw.toUpperCase();
    if (byAuctionId.has(upper)) return byAuctionId.get(upper);
    return byNormName.get(normalizeNameKey(raw));
  }

  if (playerOrIdentifier.id) {
    const idTrim = playerOrIdentifier.id.trim();
    if (IPL_2027_STATS_BY_MINI_ID[idTrim]) return IPL_2027_STATS_BY_MINI_ID[idTrim];
    const upper = idTrim.toUpperCase();
    if (byAuctionId.has(upper)) return byAuctionId.get(upper);
  }

  const candidateName = playerOrIdentifier.name || playerOrIdentifier.player_name;
  if (candidateName) {
    return byNormName.get(normalizeNameKey(candidateName));
  }
  return undefined;
}

export function getIpl2027Overall2026Stats(
  playerOrIdentifier?:
    | Player
    | string
    | { id?: string; name?: string; player_name?: string; role?: string }
    | null
): Ipl2027Overall2026Stats | null {
  return getIpl2027PlayerRecord(playerOrIdentifier)?.overall_2026 ?? null;
}

export function getIpl2027LastTournament(
  playerOrIdentifier?:
    | Player
    | string
    | { id?: string; name?: string; player_name?: string; role?: string }
    | null
): Ipl2027LastTournamentInfo | null {
  return getIpl2027PlayerRecord(playerOrIdentifier)?.last_tournament ?? null;
}

export function getIpl2027CompetitionStats(
  playerOrIdentifier?:
    | Player
    | string
    | { id?: string; name?: string; player_name?: string; role?: string }
    | null
): Ipl2027CompetitionStats[] {
  return getIpl2027PlayerRecord(playerOrIdentifier)?.by_competition ?? [];
}

/**
 * Formats an ISO date string ('YYYY-MM-DD') cleanly for display (e.g. '06 Dec 2026').
 */
export function formatCricketDate(isoDate?: string | null): string {
  if (!isoDate) return 'Unavailable';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number(m[2]) - 1;
  const mon = months[monthIdx] ?? m[2];
  return `${m[3]} ${mon} ${m[1]}`;
}

/**
 * Computes deterministic player rating points (140..1000) from verified 2026 overall stats
 * when available, or tier baseline when NO_2026_DATA.
 */
export function computeIpl2027PlayerPoints(
  rec: Ipl2027PlayerStatsRecord | undefined,
  basePriceInr: number
): number {
  const baseline = basePriceInr >= 15_000_000 ? 680 : basePriceInr >= 5_000_000 ? 450 : 250;
  if (!rec || !rec.overall_2026) return baseline;

  const bat = rec.overall_2026.batting;
  const bowl = rec.overall_2026.bowling;
  const field = rec.overall_2026.fielding;

  const runs = bat?.runs ?? 0;
  const sr = bat?.strike_rate ?? 0;
  const avg = bat?.average ?? 0;
  const wkts = bowl?.wickets ?? 0;
  const econ = bowl?.economy ?? 0;
  const catches = field?.catches ?? 0;

  let score = baseline * 0.55;
  score += Math.min(340, runs * 0.42);
  if (runs >= 50 && sr > 0) score += Math.min(80, Math.max(0, (sr - 105) * 0.7));
  if (runs >= 50 && avg > 0) score += Math.min(70, avg * 1.1);
  score += Math.min(340, wkts * 14);
  if (wkts >= 3 && econ > 0 && econ < 10) score += Math.min(70, (10 - econ) * 16);
  score += Math.min(40, catches * 3);

  return Math.max(180, Math.min(980, Math.round(score)));
}
