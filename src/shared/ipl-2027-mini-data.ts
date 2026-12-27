import rawMiniPlayers from './ipl-2027-mini-players.json';
import { OFFICIAL_IPL_FRANCHISES } from './constants';
import { Player, PlayerCategory, PlayerRole, PlayerStats2026, PlayerTier } from './types';
import { IPL_2027_OFFICIAL_RETENTIONS } from './ipl-2027-retention-data';
import { computeIpl2027PlayerPoints, getIpl2027PlayerRecord } from './ipl-2027-stats';

export const IPL_2027_MINI_SOURCE_PDF = 'TATA_IPL_2027_Auction_List_3rd_December.pdf' as const;
export const IPL_2027_MINI_EXPECTED_PLAYER_COUNT = 282 as const;
export const IPL_2027_MINI_EXPECTED_SET_COUNT = 39 as const;

export type Ipl2027MiniSpecialism = 'BATTER' | 'BOWLER' | 'ALL-ROUNDER' | 'WICKETKEEPER';
export type Ipl2027MiniClassification = 'Capped' | 'Uncapped' | 'Associate';
export type Ipl2027MiniBattingStyle = 'RHB' | 'LHB';
export type Ipl2027MiniVerificationStatus =
  | 'VERIFIED'
  | 'PENDING_OFFICIAL_VERIFICATION'
  | 'PENDING_CONFIRMATION';

export interface Ipl2027MiniPlayerRecord {
  id: string;
  auctionListNumber: number;
  firstName: string;
  surname: string;
  fullName: string;
  country: string;
  dateOfBirth: string;
  age: number;
  stateAssociation: string | null;
  specialism: Ipl2027MiniSpecialism;
  battingStyle: Ipl2027MiniBattingStyle;
  bowlingStyle: string | null;
  testCaps: number | null;
  odiCaps: number | null;
  t20Caps: number | null;
  iplCareerMatches: number | null;
  ipl2026Team: string | null;
  ipl2026Appearances: number | null;
  playerClassification: Ipl2027MiniClassification;
  basePrice: number; // Reserve Price in Lakh (exact PDF integer)
  basePriceUnit: 'INR_LAKH';
  basePriceInr: number; // Equivalent in INR Rupees (basePrice * 100_000)
  auctionSet: string;
  auctionSetNumber: number;
  isOverseas: boolean;
}

export interface Ipl2027MiniAuctionSetSummary {
  setNumber: number;
  setCode: string;
  playerCount: number;
  startListNumber: number;
  endListNumber: number;
}

export interface Ipl2027RetainedPlayerEntry {
  playerId: string;
  fullName: string;
  retentionCategory: 'RETAINED' | 'TRADED_IN';
  isOverseas: boolean;
  retentionPriceInr: number;
  verificationStatus: Ipl2027MiniVerificationStatus;
}

export interface Ipl2027MiniFranchiseLogoReference {
  type: 'component';
  component: 'FranchiseLogo';
  shortCode: string;
}

export interface Ipl2027MiniFranchiseRecord {
  franchiseId: string;
  name: string;
  shortCode: string;
  displayName: string;
  color: string;
  secondaryColor?: string;
  logoReference: Ipl2027MiniFranchiseLogoReference;
  season: '2027';
  retainedPlayers: Ipl2027RetainedPlayerEntry[];
  retentionDataStatus: Ipl2027MiniVerificationStatus;
  initialPurse: number | null;
  remainingPurse: number | null;
  purseDataStatus: Ipl2027MiniVerificationStatus;
  totalSquadSize: number | null;
  occupiedSlots: number | null;
  availableSlots: number | null;
  overseasPlayerCount: number | null;
  pendingOfficialFields: readonly string[];
}

export interface ConfigRuleEntry<T> {
  value: T;
  status: Ipl2027MiniVerificationStatus;
  note: string;
}

export interface Ipl2027MiniAuctionConfig {
  season: '2027';
  format: 'IPL_2027_MINI';
  maxSquadSize: ConfigRuleEntry<number | null>;
  minSquadSize: ConfigRuleEntry<number | null>;
  overseasSquadLimit: ConfigRuleEntry<number | null>;
  maxOverseasInPlayingXI: ConfigRuleEntry<number | null>;
  minWicketkeepers: ConfigRuleEntry<number | null>;
  minBowlingOptions: ConfigRuleEntry<number | null>;
  remainingAuctionSlots: {
    perFranchise: Record<string, number | null>;
    status: Ipl2027MiniVerificationStatus;
    note: string;
  };
  availablePurse: {
    perFranchise: Record<string, number | null>;
    status: Ipl2027MiniVerificationStatus;
    note: string;
  };
  minBidIncrements: {
    incrementsInr: number[] | null;
    status: Ipl2027MiniVerificationStatus;
    note: string;
  };
  playerEligibility: {
    sourcePdf: typeof IPL_2027_MINI_SOURCE_PDF;
    totalAuctionListedPlayers: number;
    totalAuctionSets: number;
    classificationsAllowed: readonly Ipl2027MiniClassification[];
    status: Ipl2027MiniVerificationStatus;
  };
}

export interface Ipl2027MiniValidationReport {
  valid: boolean;
  totalPlayers: number;
  totalSets: number;
  hasExact282Players: boolean;
  hasUniqueListNumbers: boolean;
  hasContiguousListNumbers1To282: boolean;
  hasAll39Sets: boolean;
  hasUniqueIds: boolean;
  allNamesValid: boolean;
  allBasePricesValid: boolean;
  allClassificationsValid: boolean;
  playersPerSet: Ipl2027MiniAuctionSetSummary[];
  playersPerSpecialism: Record<string, number>;
  playersPerCountry: Record<string, number>;
  playersPerClassification: Record<string, number>;
  basePriceDistributionLakh: Record<string, number>;
  missingFieldCounts: Record<string, number>;
  duplicateFullNames: string[];
  errors: string[];
  warnings: string[];
}

/**
 * Authoritative 282-player IPL 2027 Mini Auction dataset extracted directly
 * from TATA_IPL_2027_Auction_List_3rd_December.pdf.
 * Strictly isolated from the 274-player IPL Mega Auction dataset (ALL_PLAYERS)
 * and the 235-player PKL dataset (ALL_PKL_PLAYERS).
 */
export const IPL_2027_MINI_PLAYERS: readonly Ipl2027MiniPlayerRecord[] =
  rawMiniPlayers as Ipl2027MiniPlayerRecord[];

/**
 * All 39 official auction sets in exact sequence (1..39).
 */
export const IPL_2027_MINI_AUCTION_SETS: readonly Ipl2027MiniAuctionSetSummary[] = (() => {
  const bySet = new Map<number, Ipl2027MiniAuctionSetSummary>();
  for (const player of IPL_2027_MINI_PLAYERS) {
    const existing = bySet.get(player.auctionSetNumber);
    if (!existing) {
      bySet.set(player.auctionSetNumber, {
        setNumber: player.auctionSetNumber,
        setCode: player.auctionSet,
        playerCount: 1,
        startListNumber: player.auctionListNumber,
        endListNumber: player.auctionListNumber,
      });
    } else {
      existing.playerCount++;
      existing.startListNumber = Math.min(existing.startListNumber, player.auctionListNumber);
      existing.endListNumber = Math.max(existing.endListNumber, player.auctionListNumber);
    }
  }
  return Array.from(bySet.values()).sort((a, b) => a.setNumber - b.setNumber);
})();

/**
 * Dedicated registry of the 10 official IPL franchises for IPL 2027 Mini Auction.
 * Retention and purse values are sourced from the official 2027 retained-player PDF.
 */
export const IPL_2027_MINI_FRANCHISES: readonly Ipl2027MiniFranchiseRecord[] =
  OFFICIAL_IPL_FRANCHISES.map(f => {
    const retention = IPL_2027_OFFICIAL_RETENTIONS.find(entry => entry.franchiseId === f.id);

    return {
      franchiseId: f.id,
      name: f.name,
      shortCode: f.short_code,
      displayName: `${f.name} (${f.short_code})`,
      color: f.color,
      secondaryColor: f.secondary_color,
      logoReference: {
        type: 'component',
        component: 'FranchiseLogo',
        shortCode: f.short_code,
      },
      season: '2027',
      retainedPlayers: (retention?.retainedPlayers || []).map(player => ({
        playerId: player.playerId,
        fullName: player.fullName,
        retentionCategory: player.retentionCategory,
        isOverseas: player.isOverseas,
        retentionPriceInr: player.retentionAmountInr,
        verificationStatus: 'VERIFIED',
      })),
      retentionDataStatus: retention ? 'VERIFIED' : 'PENDING_OFFICIAL_VERIFICATION',
      initialPurse: retention?.initialPurseInr ?? null,
      remainingPurse: retention?.remainingPurseInr ?? null,
      purseDataStatus: retention ? 'VERIFIED' : 'PENDING_OFFICIAL_VERIFICATION',
      totalSquadSize: retention ? 25 : null,
      occupiedSlots: retention?.retainedPlayerCount ?? null,
      availableSlots: retention?.availableSquadSlots ?? null,
      overseasPlayerCount: retention?.overseasPlayerCount ?? null,
      pendingOfficialFields: retention
        ? []
        : ['retainedPlayers', 'initialPurse', 'remainingPurse', 'squadSlots', 'overseasPlayerCount'],
    };
  });

const isRetentionDatasetComplete =
  IPL_2027_OFFICIAL_RETENTIONS.length === OFFICIAL_IPL_FRANCHISES.length;

function buildVerifiedFranchiseNumberMap(
  valueForFranchise: (franchiseId: string) => number | null
): Record<string, number | null> {
  const map: Record<string, number | null> = {};
  for (const franchise of IPL_2027_MINI_FRANCHISES) {
    map[franchise.shortCode] = valueForFranchise(franchise.franchiseId);
  }
  return map;
}

/**
 * Typed configuration template for IPL 2027 Mini Auction.
 * Retention and purse data are verified separately; remaining auction rules are pending.
 */
export const IPL_2027_MINI_CONFIG_TEMPLATE: Ipl2027MiniAuctionConfig = {
  season: '2027',
  format: 'IPL_2027_MINI',
  maxSquadSize: {
    value: 25,
    status: 'VERIFIED',
    note: 'The official franchise retention release reports 66 open positions across 10 teams (25 maximum squad slots each).',
  },
  minSquadSize: {
    value: null,
    status: 'PENDING_CONFIRMATION',
    note: 'Awaiting official IPL 2027 Mini Auction minimum squad size requirement.',
  },
  overseasSquadLimit: {
    value: 8,
    status: 'VERIFIED',
    note: 'Official retention data reports 25 overseas slots across 10 franchises (8 maximum overseas players per squad).',
  },
  maxOverseasInPlayingXI: {
    value: 4,
    status: 'VERIFIED',
    note: 'IPL Playing Conditions limit overseas players in a playing XI to four.',
  },
  minWicketkeepers: {
    value: null,
    status: 'PENDING_CONFIRMATION',
    note: 'Awaiting confirmation of Playing XI wicketkeeper requirement for Mini Auction.',
  },
  minBowlingOptions: {
    value: null,
    status: 'PENDING_CONFIRMATION',
    note: 'Awaiting confirmation of Playing XI bowling-option requirement for Mini Auction.',
  },
  remainingAuctionSlots: {
    perFranchise: buildVerifiedFranchiseNumberMap(
      id => IPL_2027_OFFICIAL_RETENTIONS.find(entry => entry.franchiseId === id)?.availableSquadSlots ?? null
    ),
    status: isRetentionDatasetComplete ? 'VERIFIED' : 'PENDING_OFFICIAL_VERIFICATION',
    note: 'Calculated from the official 25-player squad ceiling minus each franchise retained count.',
  },
  availablePurse: {
    perFranchise: buildVerifiedFranchiseNumberMap(
      id => IPL_2027_OFFICIAL_RETENTIONS.find(entry => entry.franchiseId === id)?.remainingPurseInr ?? null
    ),
    status: isRetentionDatasetComplete ? 'VERIFIED' : 'PENDING_OFFICIAL_VERIFICATION',
    note: 'Derived from the ₹130 crore purse minus official retained salaries and franchise retention adjustment.',
  },
  minBidIncrements: {
    incrementsInr: null,
    status: 'PENDING_CONFIRMATION',
    note: 'Awaiting official 2027 Mini Auction bid increment slab confirmation.',
  },
  playerEligibility: {
    sourcePdf: IPL_2027_MINI_SOURCE_PDF,
    totalAuctionListedPlayers: IPL_2027_MINI_PLAYERS.length,
    totalAuctionSets: IPL_2027_MINI_AUCTION_SETS.length,
    classificationsAllowed: ['Capped', 'Uncapped', 'Associate'],
    status: 'VERIFIED',
  },
};

export const IPL_2027_MINI_PENDING_OFFICIAL_RECORDS: readonly string[] = [
  'Confirmed 2027 Mini Auction minimum squad size',
  'Confirmed 2027 bid increment slabs and RTM (Right to Match) applicability, if any',
  'Verified 2026/career statistical links and portraits for newly listed Mini Auction players',
] as const;

export function getMini2027PlayerById(id: string): Ipl2027MiniPlayerRecord | undefined {
  return IPL_2027_MINI_PLAYERS.find(p => p.id === id);
}

export function getMini2027PlayerByListNumber(listNumber: number): Ipl2027MiniPlayerRecord | undefined {
  return IPL_2027_MINI_PLAYERS.find(p => p.auctionListNumber === listNumber);
}

export function getMini2027PlayersBySet(setCodeOrNumber: string | number): Ipl2027MiniPlayerRecord[] {
  if (typeof setCodeOrNumber === 'number') {
    return IPL_2027_MINI_PLAYERS.filter(p => p.auctionSetNumber === setCodeOrNumber);
  }
  const upper = setCodeOrNumber.trim().toUpperCase();
  return IPL_2027_MINI_PLAYERS.filter(p => p.auctionSet.toUpperCase() === upper);
}

export function getMini2027PlayersBySpecialism(
  specialism: Ipl2027MiniSpecialism
): Ipl2027MiniPlayerRecord[] {
  return IPL_2027_MINI_PLAYERS.filter(p => p.specialism === specialism);
}

export function getMini2027PlayersByClassification(
  classification: Ipl2027MiniClassification
): Ipl2027MiniPlayerRecord[] {
  return IPL_2027_MINI_PLAYERS.filter(p => p.playerClassification === classification);
}

export function getMini2027FranchiseByCode(
  shortCode: string
): Ipl2027MiniFranchiseRecord | undefined {
  const upper = shortCode.trim().toUpperCase();
  return IPL_2027_MINI_FRANCHISES.find(f => f.shortCode === upper);
}

export function searchMini2027Players(query: string): Ipl2027MiniPlayerRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...IPL_2027_MINI_PLAYERS];
  return IPL_2027_MINI_PLAYERS.filter(
    p =>
      p.fullName.toLowerCase().includes(q) ||
      p.country.toLowerCase().includes(q) ||
      p.auctionSet.toLowerCase().includes(q) ||
      p.specialism.toLowerCase().includes(q) ||
      (p.ipl2026Team && p.ipl2026Team.toLowerCase().includes(q)) ||
      (p.stateAssociation && p.stateAssociation.toLowerCase().includes(q))
  );
}

function mapSpecialismToPlayerRole(specialism: Ipl2027MiniSpecialism): PlayerRole {
  switch (specialism) {
    case 'BATTER':
      return 'Batter';
    case 'BOWLER':
      return 'Bowler';
    case 'ALL-ROUNDER':
      return 'All-Rounder';
    case 'WICKETKEEPER':
      return 'Wicketkeeper';
  }
}

function deriveInitials(firstName: string, surname: string): string {
  const f = (firstName || '').trim().charAt(0).toUpperCase();
  const s = (surname || '').trim().charAt(0).toUpperCase();
  return `${f}${s}`.trim() || 'PL';
}

/**
 * Non-destructive adapter converting a Mini 2027 PDF record into the shared `Player`
 * shape without mutating `ALL_PLAYERS` or inventing missing career/2026 stats.
 */
export function adaptMini2027RecordToPlayer(raw: Ipl2027MiniPlayerRecord): Player {
  const tier: PlayerTier =
    raw.basePriceInr >= 15_000_000 ? 'A' : raw.basePriceInr >= 5_000_000 ? 'B' : 'C';

  const category: PlayerCategory =
    tier === 'A'
      ? raw.isOverseas
        ? 'International Star'
        : 'Marquee'
      : raw.playerClassification === 'Capped'
        ? 'Domestic Proven'
        : 'Emerging Talent';

  const rec2027 = getIpl2027PlayerRecord(raw.id);
  const ov = rec2027?.overall_2026 ?? null;
  const ovBat = ov?.batting ?? null;
  const ovBowl = ov?.bowling ?? null;
  const ovField = ov?.fielding ?? null;
  const hasVerified = Boolean(ov);
  const computedPoints = computeIpl2027PlayerPoints(rec2027, raw.basePriceInr);
  const parsedHs = ovBat?.high_score ? parseInt(String(ovBat.high_score).replace(/\D/g, ''), 10) || 0 : 0;

  const stats2026: PlayerStats2026 = {
    season: '2026',
    source: hasVerified ? 'IPL 2027 Verified 2026 Dataset' : IPL_2027_MINI_SOURCE_PDF,
    last_updated: '2026-12-10',
    verification_status: hasVerified ? 'verified' : 'unavailable',
    stat_label: hasVerified
      ? `Verified 2026 Overall (${rec2027?.source_count ?? 0} competition${rec2027?.source_count === 1 ? '' : 's'})`
      : 'Official 2027 Mini Auction List Entry',
    matches: ovBat?.matches ?? ovBowl?.matches ?? raw.ipl2026Appearances ?? 0,
    innings: ovBat?.innings ?? 0,
    runs: ovBat?.runs ?? 0,
    highest_score: parsedHs,
    batting_average: ovBat?.average ?? 0,
    strike_rate: ovBat?.strike_rate ?? 0,
    fifties: ovBat?.fifties ?? 0,
    hundreds: ovBat?.hundreds ?? 0,
    fours: ovBat?.fours ?? 0,
    sixes: ovBat?.sixes ?? 0,
    wickets: ovBowl?.wickets ?? 0,
    economy_rate: ovBowl?.economy ?? 0,
    bowling_average: ovBowl?.average ?? 0,
    best_bowling: ovBowl?.best ?? '—',
    maidens: ovBowl?.maidens ?? 0,
    dot_balls: 0,
    catches: ovField?.catches ?? 0,
    stumpings: ovField?.stumpings ?? 0,
    player_points: computedPoints,
  };

  return {
    id: raw.id,
    name: raw.fullName,
    player_name: raw.fullName,
    role: mapSpecialismToPlayerRole(raw.specialism),
    country: raw.country,
    nationality: raw.country,
    home_state: raw.stateAssociation || raw.country,
    batting_style: raw.battingStyle,
    bowling_style: raw.bowlingStyle || '—',
    base_price: raw.basePriceInr,
    capped: raw.playerClassification === 'Capped',
    tier,
    initials: deriveInitials(raw.firstName, raw.surname),
    category,
    image_url: '',
    has_photo: false,
    stats_2026: stats2026,
    player_points: computedPoints,
    has_verified_stats: hasVerified,
    ipl_2027_data_status: rec2027?.data_status,
  };
}

/**
 * Validates the extracted 282-player IPL 2027 Mini Auction dataset against all PDF invariants.
 */
export function validateIpl2027MiniDataset(
  players: readonly Ipl2027MiniPlayerRecord[] = IPL_2027_MINI_PLAYERS
): Ipl2027MiniValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const validSpecialisms = new Set<string>(['BATTER', 'BOWLER', 'ALL-ROUNDER', 'WICKETKEEPER']);
  const validClassifications = new Set<string>(['Capped', 'Uncapped', 'Associate']);

  const idSet = new Set<string>();
  const listNoSet = new Set<number>();
  const setNumbers = new Set<number>();
  const fullNameCounts = new Map<string, number>();

  const playersPerSpecialism: Record<string, number> = {};
  const playersPerCountry: Record<string, number> = {};
  const playersPerClassification: Record<string, number> = {};
  const basePriceDistributionLakh: Record<string, number> = {};
  const missingFieldCounts: Record<string, number> = {
    stateAssociation: 0,
    bowlingStyle: 0,
    testCaps: 0,
    odiCaps: 0,
    t20Caps: 0,
    iplCareerMatches: 0,
    ipl2026Team: 0,
    ipl2026Appearances: 0,
  };

  let allNamesValid = true;
  let allBasePricesValid = true;
  let allClassificationsValid = true;

  for (const p of players) {
    if (idSet.has(p.id)) {
      errors.push(`Duplicate player ID: ${p.id}`);
    }
    idSet.add(p.id);

    if (listNoSet.has(p.auctionListNumber)) {
      errors.push(`Duplicate auctionListNumber: ${p.auctionListNumber}`);
    }
    listNoSet.add(p.auctionListNumber);

    setNumbers.add(p.auctionSetNumber);

    if (!p.firstName?.trim() || !p.surname?.trim() || !p.fullName?.trim()) {
      allNamesValid = false;
      errors.push(`Invalid name on list #${p.auctionListNumber}`);
    }

    if (!validSpecialisms.has(p.specialism)) {
      errors.push(`Invalid specialism "${p.specialism}" on list #${p.auctionListNumber}`);
    }

    if (!validClassifications.has(p.playerClassification)) {
      allClassificationsValid = false;
      errors.push(`Invalid classification "${p.playerClassification}" on list #${p.auctionListNumber}`);
    }

    if (
      typeof p.basePrice !== 'number' ||
      !Number.isFinite(p.basePrice) ||
      p.basePrice <= 0 ||
      p.basePriceInr !== p.basePrice * 100_000
    ) {
      allBasePricesValid = false;
      errors.push(`Invalid base price on list #${p.auctionListNumber}`);
    }

    const nameKey = p.fullName.trim().toLowerCase();
    fullNameCounts.set(nameKey, (fullNameCounts.get(nameKey) || 0) + 1);

    playersPerSpecialism[p.specialism] = (playersPerSpecialism[p.specialism] || 0) + 1;
    playersPerCountry[p.country] = (playersPerCountry[p.country] || 0) + 1;
    playersPerClassification[p.playerClassification] =
      (playersPerClassification[p.playerClassification] || 0) + 1;
    const priceKey = String(p.basePrice);
    basePriceDistributionLakh[priceKey] = (basePriceDistributionLakh[priceKey] || 0) + 1;

    if (p.stateAssociation === null) missingFieldCounts.stateAssociation++;
    if (p.bowlingStyle === null) missingFieldCounts.bowlingStyle++;
    if (p.testCaps === null) missingFieldCounts.testCaps++;
    if (p.odiCaps === null) missingFieldCounts.odiCaps++;
    if (p.t20Caps === null) missingFieldCounts.t20Caps++;
    if (p.iplCareerMatches === null) missingFieldCounts.iplCareerMatches++;
    if (p.ipl2026Team === null) missingFieldCounts.ipl2026Team++;
    if (p.ipl2026Appearances === null) missingFieldCounts.ipl2026Appearances++;
  }

  const hasExact282Players = players.length === IPL_2027_MINI_EXPECTED_PLAYER_COUNT;
  if (!hasExact282Players) {
    errors.push(`Expected ${IPL_2027_MINI_EXPECTED_PLAYER_COUNT} players, found ${players.length}`);
  }

  const hasUniqueListNumbers = listNoSet.size === players.length;
  let hasContiguousListNumbers1To282 = hasUniqueListNumbers && hasExact282Players;
  for (let n = 1; n <= IPL_2027_MINI_EXPECTED_PLAYER_COUNT; n++) {
    if (!listNoSet.has(n)) {
      hasContiguousListNumbers1To282 = false;
      errors.push(`Missing auctionListNumber: ${n}`);
    }
  }

  const hasAll39Sets = setNumbers.size === IPL_2027_MINI_EXPECTED_SET_COUNT;
  if (!hasAll39Sets) {
    errors.push(`Expected ${IPL_2027_MINI_EXPECTED_SET_COUNT} sets, found ${setNumbers.size}`);
  }

  const hasUniqueIds = idSet.size === players.length;

  const duplicateFullNames = Array.from(fullNameCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([name]) => name);

  if (duplicateFullNames.length > 0) {
    warnings.push(`Duplicate full names found: ${duplicateFullNames.join(', ')}`);
  }

  return {
    valid: errors.length === 0,
    totalPlayers: players.length,
    totalSets: setNumbers.size,
    hasExact282Players,
    hasUniqueListNumbers,
    hasContiguousListNumbers1To282,
    hasAll39Sets,
    hasUniqueIds,
    allNamesValid,
    allBasePricesValid,
    allClassificationsValid,
    playersPerSet: [...IPL_2027_MINI_AUCTION_SETS],
    playersPerSpecialism,
    playersPerCountry,
    playersPerClassification,
    basePriceDistributionLakh,
    missingFieldCounts,
    duplicateFullNames,
    errors,
    warnings,
  };
}
