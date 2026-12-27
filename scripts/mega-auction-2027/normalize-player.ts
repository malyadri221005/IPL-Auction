import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface ShortlistEntry {
  auction_id: string;
  name: string;
  normalized_name: string;
  country: string;
  role: string;
  capped_uncapped: string;
  base_price_lakhs: number | null;
  team_2026: string;
}

const TEAM_CODE_NORMALIZATION: Record<string, string> = {
  CSK: 'CSK',
  DC: 'DC',
  GT: 'GT',
  KKR: 'KKR',
  LSG: 'LSG',
  MI: 'MI',
  PBKS: 'PBKS',
  RR: 'RR',
  RCB: 'RCB',
  SRH: 'SRH',
};

const KNOWN_OFFICIAL_TEAM_NAMES: Record<string, string> = {
  CSK: 'Chennai Super Kings',
  DC: 'Delhi Capitals',
  GT: 'Gujarat Titans',
  KKR: 'Kolkata Knight Riders',
  LSG: 'Lucknow Super Giants',
  MI: 'Mumbai Indians',
  PBKS: 'Punjab Kings',
  RR: 'Rajasthan Royals',
  RCB: 'Royal Challengers Bengaluru',
  SRH: 'Sunrisers Hyderabad',
};

export function normalizeTeamCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  return TEAM_CODE_NORMALIZATION[upper] ?? null;
}

export function getExpectedTeamName(code: string): string {
  return KNOWN_OFFICIAL_TEAM_NAMES[code] ?? code;
}

/**
 * Normalizes a player name for matching while preserving the original official
 * name separately. Strips diacritics, punctuation, and collapses whitespace.
 */
export function normalizePlayerName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Extracts official IPL player UUID and slug from a relative or absolute
 * `/players/<uuid>/<slug>` path.
 */
export function parseProfileUrl(rawPath: string | null | undefined): {
  profileUrl: string | null;
  uuid: string | null;
  slug: string | null;
} {
  if (!rawPath || typeof rawPath !== 'string') {
    return { profileUrl: null, uuid: null, slug: null };
  }
  const trimmed = rawPath.trim();
  const abs = trimmed.startsWith('http')
    ? trimmed
    : trimmed.startsWith('/')
      ? `https://www.iplt20.com${trimmed}`
      : `https://www.iplt20.com/${trimmed}`;
  const match = abs.match(/\/players\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([^/?#]+)/i);
  if (!match) {
    return { profileUrl: null, uuid: null, slug: null };
  }
  return {
    profileUrl: `https://www.iplt20.com/players/${match[1].toLowerCase()}/${match[2].toLowerCase()}`,
    uuid: match[1].toLowerCase(),
    slug: match[2].toLowerCase(),
  };
}

/**
 * Checks whether a profile URL slug plausibly matches the player's official
 * name. Guards against real source-site bugs (e.g. an unsold table row whose
 * link points to an unrelated player's profile).
 */
export function doesSlugMatchName(playerName: string, slug: string | null): boolean {
  if (!slug) return false;
  const nameTokens = normalizePlayerName(playerName)
    .split(' ')
    .filter((t) => t.length >= 2);
  const slugTokens = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((t) => t.length >= 2);
  if (nameTokens.length === 0 || slugTokens.length === 0) return false;
  const overlap = nameTokens.filter((t) => slugTokens.includes(t));
  if (overlap.length === 0) return false;
  // Require strong overlap: either last name matches or >= 50% of tokens match
  const lastName = nameTokens[nameTokens.length - 1];
  return slugTokens.includes(lastName) || overlap.length / nameTokens.length >= 0.5;
}

/**
 * Simple Levenshtein edit distance for detecting minor official spelling
 * differences (e.g. "Jhathavedh Subramanyan" vs "Jhatavedh Subramanyan").
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

/**
 * Checks whether two official-site names on the SAME franchise unambiguously
 * represent the same player despite middle-name omission or minor transliteration
 * differences (e.g. "Sukhdeep Singh Bajwa" vs "Sukhdeep Bajwa",
 * "Md Kounain Quraishi" vs "Kounain Quraishi",
 * "Aryaman Singh Dhaliwal" vs "Aryaman Singh",
 * "Jhathavedh Subramanyan" vs "Jhatavedh Subramanyan").
 */
export function areLikelySamePlayerName(a: string, b: string): boolean {
  const na = normalizePlayerName(a);
  const nb = normalizePlayerName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  // Minor spelling/transliteration difference on full normalized string
  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  if (levenshteinDistance(compactA, compactB) <= 2 && Math.min(compactA.length, compactB.length) >= 6) {
    return true;
  }

  // Subset-token rule: shorter name has >= 2 tokens and ALL its tokens appear in longer name
  const ta = na.split(' ').filter((t) => t.length >= 2);
  const tb = nb.split(' ').filter((t) => t.length >= 2);
  const [shortTokens, longTokens] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (shortTokens.length >= 2 && shortTokens.every((t) => longTokens.includes(t))) {
    return true;
  }

  return false;
}

/**
 * Builds a stable, deterministic player ID so repeated scrapes upsert cleanly.
 * Uses the verified official IPL player UUID when available, otherwise a SHA-256
 * digest derived from the normalized player name.
 */
export function buildStablePlayerId(params: {
  officialUuid?: string | null;
  playerName: string;
}): string {
  if (params.officialUuid) {
    return params.officialUuid.toLowerCase();
  }
  const norm = normalizePlayerName(params.playerName);
  const hash = crypto.createHash('sha256').update(`ipl2027:${norm}`).digest('hex').slice(0, 16);
  return `ipl2027_${hash}`;
}

/**
 * Parses price displays such as "₹18 Cr", "₹0.3 Cr", "₹30 L" into Crores.
 */
export function parsePriceToCrores(display: string | null | undefined): number | null {
  if (!display) return null;
  const cleaned = display.replace(/,/g, '').trim();
  const crMatch = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*Cr/i);
  if (crMatch) {
    return Number(parseFloat(crMatch[1]).toFixed(2));
  }
  const lakhMatch = cleaned.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:L|Lakh|Lakhs)\b/i);
  if (lakhMatch) {
    return Number((parseFloat(lakhMatch[1]) / 100).toFixed(2));
  }
  const numMatch = cleaned.match(/^₹?\s*([0-9]+(?:\.[0-9]+)?)$/);
  if (numMatch) {
    return Number(parseFloat(numMatch[1]).toFixed(2));
  }
  return null;
}

export function normalizeRole(role: string | null | undefined): string | null {
  if (!role) return null;
  const r = role.trim().toLowerCase();
  if (r.includes('wicket')) return 'Wicketkeeper';
  if (r.includes('all')) return 'All-Rounder';
  if (r.includes('bowl')) return 'Bowler';
  if (r.includes('bat')) return 'Batter';
  return role.trim();
}

export type MembershipTypeValue = 'RETAINED' | 'AUCTION_PURCHASED' | 'TRADED' | 'UNKNOWN';

/**
 * Maps the official IPL 2027 auction team-table status label to our explicit
 * enum. Never guesses or defaults an unknown label to AUCTION_PURCHASED.
 */
export function classifyMembershipFromOfficialStatus(
  rawStatus: string | null | undefined,
  isConfirmedAuctionPurchase: boolean
): MembershipTypeValue {
  const s = (rawStatus ?? '').trim().toLowerCase();
  if (s === 'retained') return 'RETAINED';
  if (s === 'traded' || s === 'trade') return 'TRADED';
  if (s === 'new' || s === 'bought' || s === 'sold' || s === 'rtm') {
    return isConfirmedAuctionPurchase ? 'AUCTION_PURCHASED' : 'UNKNOWN';
  }
  if (isConfirmedAuctionPurchase) return 'AUCTION_PURCHASED';
  return 'UNKNOWN';
}

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/**
 * Loads the optional 282-player IPL 2027 auction shortlist CSV if present in
 * the project (`data/ipl-2027/ipl_2027_player_master_dataset.csv`).
 */
export function loadOptionalShortlist(projectRoot = process.cwd()): {
  path: string | null;
  entries: ShortlistEntry[];
  byNormalizedName: Map<string, ShortlistEntry[]>;
} {
  const candidates = [
    path.join(projectRoot, 'data', '03_IPL_2027_MINI_AUCTION', 'datasets', 'ipl_2027_player_master_dataset.csv'),
    path.join(projectRoot, 'data', 'ipl-2027', 'ipl_2027_player_master_dataset.csv'),
  ];
  const candidate = candidates.find((p) => fs.existsSync(p)) ?? null;
  const byNormalizedName = new Map<string, ShortlistEntry[]>();
  if (!candidate) {
    return { path: null, entries: [], byNormalizedName };
  }
  const raw = fs.readFileSync(candidate, 'utf-8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { path: candidate, entries: [], byNormalizedName };
  }
  const headers = parseCsvLine(lines[0]);
  const col = (name: string) => headers.indexOf(name);
  const idxId = col('auction_id');
  const idxName = col('name');
  const idxCountry = col('country');
  const idxRole = col('role');
  const idxCapped = col('capped_uncapped');
  const idxBase = col('base_price');
  const idxTeam26 = col('team_2026');

  const entries: ShortlistEntry[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i]);
    const name = vals[idxName] ?? '';
    if (!name.trim()) continue;
    const baseRaw = vals[idxBase];
    const entry: ShortlistEntry = {
      auction_id: vals[idxId] ?? '',
      name: name.trim(),
      normalized_name: normalizePlayerName(name),
      country: (vals[idxCountry] ?? '').trim(),
      role: (vals[idxRole] ?? '').trim(),
      capped_uncapped: (vals[idxCapped] ?? '').trim(),
      base_price_lakhs: baseRaw && !Number.isNaN(Number(baseRaw)) ? Number(baseRaw) : null,
      team_2026: (vals[idxTeam26] ?? '').trim(),
    };
    entries.push(entry);
    const list = byNormalizedName.get(entry.normalized_name) ?? [];
    list.push(entry);
    byNormalizedName.set(entry.normalized_name, list);
  }
  return { path: candidate, entries, byNormalizedName };
}

export function matchShortlistEntry(
  playerName: string,
  byNormalizedName: Map<string, ShortlistEntry[]>
): { entry: ShortlistEntry | null; ambiguous: boolean } {
  const norm = normalizePlayerName(playerName);
  const hits = byNormalizedName.get(norm) ?? [];
  if (hits.length === 1) {
    return { entry: hits[0], ambiguous: false };
  }
  if (hits.length > 1) {
    return { entry: null, ambiguous: true };
  }
  return { entry: null, ambiguous: false };
}
