import {
  BoughtPlayer,
  MiniAuctionConfigOrigin,
  MiniAuctionFranchiseState,
  MiniAuctionRoomState,
  MiniAuctionVerifiedRules,
  Participant,
  Player,
  RoomSettings,
} from './types';
import {
  IPL_2027_MINI_FRANCHISES,
  Ipl2027MiniFranchiseLogoReference,
} from './ipl-2027-mini-data';
import {
  getMini2027PlayerById,
  getMini2027RawPlayerById,
  isActiveMiniAuctionManager,
  isPlayerOverseas,
} from './ipl-2027-mini-backend';

export type MiniSquadComplianceStatus =
  | 'VALID'
  | 'INVALID'
  | 'PENDING_OFFICIAL_VERIFICATION';

export interface MiniRuleCheckResult {
  ruleKey: string;
  label: string;
  status: MiniSquadComplianceStatus;
  message: string;
}

export interface MiniEvaluationRetainedPlayer {
  playerId: string;
  fullName: string;
  country: string;
  specialism: string;
  isOverseas: boolean;
  retentionPriceInr: number | null;
  retentionCategory?: 'RETAINED' | 'TRADED_IN';
  retentionStatus: 'VERIFIED_RETAINED' | 'TEST_ONLY_RETAINED' | 'PENDING_VERIFICATION';
  player: Player;
}

export interface MiniEvaluationAuctionPurchase {
  playerId: string;
  fullName: string;
  country: string;
  specialism: string;
  isOverseas: boolean;
  basePriceInr: number;
  finalPriceInr: number;
  auctionSet: string | null;
  auctionSetNumber: number | null;
  auctionListNumber: number | null;
  purchaseStatus: 'SOLD';
  bidsCount: number;
  roundNumber: number;
  player: Player;
}

export interface MiniPlayerComposition {
  totalPlayers: number;
  indianPlayers: number;
  overseasPlayers: number;
  unknownCountryPlayers: number;
  batters: number;
  bowlers: number;
  allRounders: number;
  wicketkeepers: number;
  unknownRolePlayers: number;
  retainedCount: number;
  purchasedCount: number;
  countsConsistent: boolean;
}

export interface MiniFranchiseFinalSummary {
  franchiseId: string;
  franchiseName: string;
  shortCode: string;
  color: string;
  secondaryColor?: string;
  logoReference: Ipl2027MiniFranchiseLogoReference;
  managerId: string | null;
  managerName: string | null;
  hasActiveManager: boolean;
  initialPurseInr: number | null;
  retentionExpenditureInr: number | null;
  retentionAdjustmentInr: number | null;
  auctionExpenditureInr: number;
  totalExpenditureInr: number | null;
  remainingPurseInr: number | null;
  totalSquadSize: number;
  retainedCount: number;
  purchasedCount: number;
  indianPlayerCount: number;
  overseasPlayerCount: number;
  availableSquadSlots: number | null;
  retainedPlayers: MiniEvaluationRetainedPlayer[];
  auctionPurchases: MiniEvaluationAuctionPurchase[];
  composition: MiniPlayerComposition;
  complianceStatus: MiniSquadComplianceStatus;
  ruleChecks: MiniRuleCheckResult[];
  complianceErrors: string[];
  pendingRules: string[];
}

export interface MiniAuctionHistoryEntry {
  sequence: number;
  playerId: string;
  playerName: string;
  specialism: string;
  country: string;
  franchiseId: string | null;
  franchiseName: string | null;
  franchiseShortCode: string | null;
  franchiseColor: string | null;
  winningManagerId: string | null;
  winningManagerName: string | null;
  basePriceInr: number;
  finalSalePriceInr: number;
  auctionSet: string | null;
  auctionSetNumber: number | null;
  auctionListNumber: number | null;
  status: 'SOLD' | 'UNSOLD';
  roundNumber: number;
  bidsCount: number;
}

export interface MiniAuctionUnsoldEntry {
  playerId: string;
  playerName: string;
  specialism: string;
  country: string;
  basePriceInr: number;
  auctionSet: string | null;
  auctionSetNumber: number | null;
  auctionListNumber: number | null;
  status: 'UNSOLD';
}

export interface MiniAuctionGlobalValidationSummary {
  overallStatus: MiniSquadComplianceStatus;
  duplicatePlayerIds: string[];
  errors: string[];
  pendingOfficialRules: string[];
  validChecks: string[];
}

export interface MiniAuctionFinalEvaluation {
  format: 'IPL_2027_MINI';
  roomCode: string;
  roomName: string;
  configOrigin: MiniAuctionConfigOrigin;
  status: string;
  completedAt: number;
  startedAt: number | null;
  durationMs: number | null;
  totalFranchises: number;
  activeManagersCount: number;
  totalPlayersSold: number;
  totalPlayersUnsold: number;
  totalRetainedPlayers: number;
  totalAuctionExpenditureInr: number;
  franchises: MiniFranchiseFinalSummary[];
  auctionHistory: MiniAuctionHistoryEntry[];
  unsoldPlayers: MiniAuctionUnsoldEntry[];
  globalValidation: MiniAuctionGlobalValidationSummary;
}

export interface MiniCompletedBidInput {
  player_id: string;
  player: Player;
  bids_count: number;
  final_price: number;
  winner_id: string;
  round_number?: number;
  sequence_number?: number;
  timestamp?: number;
}

export interface ComputeMiniEvaluationInput {
  roomCode: string;
  roomName?: string;
  status?: string;
  participants: Participant[];
  miniState?: MiniAuctionRoomState | null;
  settings?: RoomSettings | null;
  allCompletedBids?: MiniCompletedBidInput[];
  unsoldPool?: (Player | string)[];
  bidEvents?: Array<{ player_id?: string; participant_id?: string }>;
  startedAt?: number | null;
  completedAt?: number | null;
}

function normalizeNameKey(name: string | undefined | null): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveCountryClassification(countryRaw: string | undefined | null): 'INDIA' | 'OVERSEAS' | 'UNKNOWN' {
  const c = (countryRaw || '').trim();
  if (!c || c === '—' || c.toLowerCase() === 'unknown') return 'UNKNOWN';
  return c.toLowerCase() === 'india' ? 'INDIA' : 'OVERSEAS';
}

function resolveSpecialismCategory(
  specialismRaw: string | undefined | null
): { label: string; bucket: 'batters' | 'bowlers' | 'allRounders' | 'wicketkeepers' | 'unknownRolePlayers' } {
  const s = (specialismRaw || '').trim().toUpperCase();
  if (s === 'BATTER' || s === 'BAT' || s === 'BATSMAN') {
    return { label: 'Batter', bucket: 'batters' };
  }
  if (s === 'BOWLER' || s === 'BOWL') {
    return { label: 'Bowler', bucket: 'bowlers' };
  }
  if (s === 'ALL-ROUNDER' || s === 'ALL ROUNDER' || s === 'AR') {
    return { label: 'All-Rounder', bucket: 'allRounders' };
  }
  if (s === 'WICKETKEEPER' || s === 'WICKET-KEEPER' || s === 'WK') {
    return { label: 'Wicketkeeper', bucket: 'wicketkeepers' };
  }
  return { label: specialismRaw?.trim() || 'Unknown', bucket: 'unknownRolePlayers' };
}

function computeComposition(
  retained: MiniEvaluationRetainedPlayer[],
  purchased: MiniEvaluationAuctionPurchase[]
): MiniPlayerComposition {
  let indianPlayers = 0;
  let overseasPlayers = 0;
  let unknownCountryPlayers = 0;
  let batters = 0;
  let bowlers = 0;
  let allRounders = 0;
  let wicketkeepers = 0;
  let unknownRolePlayers = 0;

  const combined = [...retained, ...purchased];
  for (const entry of combined) {
    const cClass = resolveCountryClassification(entry.country);
    if ('isOverseas' in entry && entry.isOverseas) {
      overseasPlayers += 1;
    } else if (cClass === 'INDIA') {
      indianPlayers += 1;
    } else if (cClass === 'OVERSEAS') {
      overseasPlayers += 1;
    } else {
      unknownCountryPlayers += 1;
    }

    const spec = resolveSpecialismCategory(entry.specialism);
    if (spec.bucket === 'batters') batters += 1;
    else if (spec.bucket === 'bowlers') bowlers += 1;
    else if (spec.bucket === 'allRounders') allRounders += 1;
    else if (spec.bucket === 'wicketkeepers') wicketkeepers += 1;
    else unknownRolePlayers += 1;
  }

  const totalPlayers = combined.length;
  const countsConsistent =
    unknownCountryPlayers === 0 &&
    indianPlayers + overseasPlayers + unknownCountryPlayers === totalPlayers &&
    retained.length + purchased.length === totalPlayers;

  return {
    totalPlayers,
    indianPlayers,
    overseasPlayers,
    unknownCountryPlayers,
    batters,
    bowlers,
    allRounders,
    wicketkeepers,
    unknownRolePlayers,
    retainedCount: retained.length,
    purchasedCount: purchased.length,
    countsConsistent,
  };
}

export interface ValidateMiniSquadInput {
  franchiseId: string;
  franchiseName: string;
  shortCode: string;
  rules?: MiniAuctionVerifiedRules | null;
  configOrigin: MiniAuctionConfigOrigin;
  initialPurseInr: number | null;
  retentionExpenditureInr: number | null;
  auctionExpenditureInr: number;
  remainingPurseInr: number | null;
  reportedRemainingPurseInr?: number | null;
  reportedAvailableSlots?: number | null;
  retainedPlayers: MiniEvaluationRetainedPlayer[];
  auctionPurchases: MiniEvaluationAuctionPurchase[];
  composition: MiniPlayerComposition;
  duplicateCrossFranchisePlayerIds?: Set<string>;
}

/**
 * Validates final squad compliance, purse arithmetic, retention vs purchase integrity,
 * player composition metadata, and duplicate ownership rules for an IPL 2027 Mini franchise.
 */
export function validateMiniAuctionFinalSquad(input: ValidateMiniSquadInput): {
  status: MiniSquadComplianceStatus;
  ruleChecks: MiniRuleCheckResult[];
  errors: string[];
  pendingRules: string[];
} {
  const ruleChecks: MiniRuleCheckResult[] = [];
  const errors: string[] = [];
  const pendingRules: string[] = [];

  const totalSquadSize = input.composition.totalPlayers;
  const maxSquad = input.rules?.maxSquadSize ?? null;
  const minSquad = input.rules?.minSquadSize ?? null;
  const maxOverseas = input.rules?.maxOverseasInSquad ?? null;

  // 1. Official config verification status
  if (input.configOrigin === 'PENDING_OFFICIAL') {
    const msg = 'Official IPL 2027 retention rosters, purses, and squad rules are pending verification.';
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'official_config',
      label: 'Official 2027 Configuration',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else if (input.configOrigin === 'TEST_ONLY') {
    const msg = 'Room ran using test-only configuration; official 2027 BCCI rule verification is pending.';
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'official_config',
      label: 'Official 2027 Configuration',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else {
    ruleChecks.push({
      ruleKey: 'official_config',
      label: 'Official 2027 Configuration',
      status: 'VALID',
      message: 'Verified official IPL 2027 configuration applied.',
    });
  }

  // 2. Maximum Squad Size
  if (maxSquad === null) {
    const msg = 'Maximum squad size rule is pending official confirmation.';
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'max_squad_size',
      label: 'Maximum Squad Size',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else if (totalSquadSize > maxSquad) {
    const msg = `${input.shortCode} squad size (${totalSquadSize}) exceeds maximum allowed (${maxSquad}).`;
    errors.push(msg);
    ruleChecks.push({
      ruleKey: 'max_squad_size',
      label: 'Maximum Squad Size',
      status: 'INVALID',
      message: msg,
    });
  } else {
    ruleChecks.push({
      ruleKey: 'max_squad_size',
      label: 'Maximum Squad Size',
      status: 'VALID',
      message: `${totalSquadSize}/${maxSquad} players within maximum squad limit.`,
    });
  }

  // 3. Minimum Squad Size
  if (minSquad === null) {
    const msg = 'Minimum squad size requirement is pending official confirmation.';
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'min_squad_size',
      label: 'Minimum Squad Size',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else if (totalSquadSize < minSquad) {
    const msg = `${input.shortCode} squad size (${totalSquadSize}) is below minimum required (${minSquad}).`;
    errors.push(msg);
    ruleChecks.push({
      ruleKey: 'min_squad_size',
      label: 'Minimum Squad Size',
      status: 'INVALID',
      message: msg,
    });
  } else {
    ruleChecks.push({
      ruleKey: 'min_squad_size',
      label: 'Minimum Squad Size',
      status: 'VALID',
      message: `${totalSquadSize} >= ${minSquad} minimum squad requirement met.`,
    });
  }

  // 4. Overseas Player Limit
  if (maxOverseas === null) {
    const msg = 'Maximum overseas player limit is pending official confirmation.';
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'max_overseas',
      label: 'Overseas Squad Limit',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else if (input.composition.overseasPlayers > maxOverseas) {
    const msg = `${input.shortCode} overseas players (${input.composition.overseasPlayers}) exceed limit (${maxOverseas}).`;
    errors.push(msg);
    ruleChecks.push({
      ruleKey: 'max_overseas',
      label: 'Overseas Squad Limit',
      status: 'INVALID',
      message: msg,
    });
  } else {
    ruleChecks.push({
      ruleKey: 'max_overseas',
      label: 'Overseas Squad Limit',
      status: 'VALID',
      message: `${input.composition.overseasPlayers}/${maxOverseas} overseas players within limit.`,
    });
  }

  // 5. Available Squad Slots check
  if (maxSquad === null) {
    const msg = 'Available squad slots cannot be verified until max squad size is confirmed.';
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'available_slots',
      label: 'Available Squad Slots',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else {
    const expectedAvailable = maxSquad - totalSquadSize;
    if (
      input.reportedAvailableSlots !== null &&
      input.reportedAvailableSlots !== undefined &&
      input.reportedAvailableSlots !== Math.max(0, expectedAvailable)
    ) {
      const msg = `${input.shortCode} available slots mismatch: reported ${input.reportedAvailableSlots}, expected ${Math.max(0, expectedAvailable)}.`;
      errors.push(msg);
      ruleChecks.push({
        ruleKey: 'available_slots',
        label: 'Available Squad Slots',
        status: 'INVALID',
        message: msg,
      });
    } else if (expectedAvailable < 0) {
      const msg = `${input.shortCode} has negative available slots (${expectedAvailable}).`;
      errors.push(msg);
      ruleChecks.push({
        ruleKey: 'available_slots',
        label: 'Available Squad Slots',
        status: 'INVALID',
        message: msg,
      });
    } else {
      ruleChecks.push({
        ruleKey: 'available_slots',
        label: 'Available Squad Slots',
        status: 'VALID',
        message: `${expectedAvailable} remaining slot(s) of ${maxSquad}.`,
      });
    }
  }

  // 6. Duplicate entries inside this franchise squad & invalid player records / purchase amounts
  const seenLocalIds = new Set<string>();
  const seenLocalNames = new Set<string>();
  let duplicateFound = false;
  let invalidPlayerOrPrice = false;

  for (const ret of input.retainedPlayers) {
    if (!ret.playerId || !ret.fullName?.trim()) {
      invalidPlayerOrPrice = true;
      errors.push(`${input.shortCode}: Retained player record is missing ID or name.`);
    }
    const nameKey = normalizeNameKey(ret.fullName);
    if (seenLocalIds.has(ret.playerId) || (nameKey && seenLocalNames.has(nameKey))) {
      duplicateFound = true;
      errors.push(`${input.shortCode}: Duplicate player in squad (${ret.fullName}).`);
    }
    seenLocalIds.add(ret.playerId);
    if (nameKey) seenLocalNames.add(nameKey);

    if (ret.retentionPriceInr !== null && (!Number.isInteger(ret.retentionPriceInr) || ret.retentionPriceInr < 0)) {
      invalidPlayerOrPrice = true;
      errors.push(`${input.shortCode}: Invalid retention price for ${ret.fullName}.`);
    }
    if (input.duplicateCrossFranchisePlayerIds?.has(ret.playerId)) {
      duplicateFound = true;
      errors.push(`${input.shortCode}: Player ${ret.fullName} is duplicated across multiple franchises.`);
    }
  }

  for (const buy of input.auctionPurchases) {
    if (!buy.playerId || !buy.fullName?.trim()) {
      invalidPlayerOrPrice = true;
      errors.push(`${input.shortCode}: Purchased player record is missing ID or name.`);
    }
    const nameKey = normalizeNameKey(buy.fullName);
    if (seenLocalIds.has(buy.playerId) || (nameKey && seenLocalNames.has(nameKey))) {
      duplicateFound = true;
      errors.push(`${input.shortCode}: Duplicate player in squad (${buy.fullName}).`);
    }
    seenLocalIds.add(buy.playerId);
    if (nameKey) seenLocalNames.add(nameKey);

    if (
      !Number.isFinite(buy.finalPriceInr) ||
      buy.finalPriceInr <= 0 ||
      !Number.isFinite(buy.basePriceInr) ||
      buy.basePriceInr < 0 ||
      buy.finalPriceInr < buy.basePriceInr
    ) {
      invalidPlayerOrPrice = true;
      errors.push(`${input.shortCode}: Invalid purchase amount (${buy.finalPriceInr}) vs base price (${buy.basePriceInr}) for ${buy.fullName}.`);
    }
    if (input.duplicateCrossFranchisePlayerIds?.has(buy.playerId)) {
      duplicateFound = true;
      errors.push(`${input.shortCode}: Player ${buy.fullName} is duplicated across multiple franchises.`);
    }
  }

  ruleChecks.push({
    ruleKey: 'duplicate_players',
    label: 'Player Uniqueness & Integrity',
    status: duplicateFound || invalidPlayerOrPrice ? 'INVALID' : 'VALID',
    message:
      duplicateFound || invalidPlayerOrPrice
        ? 'Duplicate ownership, duplicate squad entries, or invalid purchase records detected.'
        : 'All squad entries and purchase amounts are unique and valid.',
  });

  // 7. Purse & Retention/Auction Accounting
  if (input.initialPurseInr === null || input.retentionExpenditureInr === null) {
    const msg = `${input.shortCode}: Initial purse or retention expenditure is pending official verification.`;
    pendingRules.push(msg);
    ruleChecks.push({
      ruleKey: 'purse_accounting',
      label: 'Purse & Retention Accounting',
      status: 'PENDING_OFFICIAL_VERIFICATION',
      message: msg,
    });
  } else {
    const purseErrors: string[] = [];
    if (!Number.isInteger(input.initialPurseInr) || input.initialPurseInr < 0) {
      purseErrors.push(`${input.shortCode}: Initial purse (${input.initialPurseInr}) is invalid.`);
    }
    if (!Number.isInteger(input.retentionExpenditureInr) || input.retentionExpenditureInr < 0) {
      purseErrors.push(`${input.shortCode}: Retention expenditure (${input.retentionExpenditureInr}) is invalid.`);
    }
    if (!Number.isInteger(input.auctionExpenditureInr) || input.auctionExpenditureInr < 0) {
      purseErrors.push(`${input.shortCode}: Auction expenditure (${input.auctionExpenditureInr}) is invalid.`);
    }
    const computedRemaining =
      input.initialPurseInr - input.retentionExpenditureInr - input.auctionExpenditureInr;
    if (computedRemaining < 0) {
      purseErrors.push(`${input.shortCode}: Purse overspent (remaining purse ${computedRemaining} < 0).`);
    }
    if (
      input.reportedRemainingPurseInr !== null &&
      input.reportedRemainingPurseInr !== undefined &&
      input.reportedRemainingPurseInr !== computedRemaining
    ) {
      purseErrors.push(
        `${input.shortCode}: Purse accounting mismatch (state remaining ${input.reportedRemainingPurseInr} != computed ${computedRemaining}).`
      );
    }

    if (purseErrors.length > 0) {
      errors.push(...purseErrors);
      ruleChecks.push({
        ruleKey: 'purse_accounting',
        label: 'Purse & Retention Accounting',
        status: 'INVALID',
        message: purseErrors[0],
      });
    } else {
      ruleChecks.push({
        ruleKey: 'purse_accounting',
        label: 'Purse & Retention Accounting',
        status: 'VALID',
        message: 'Initial purse, retention spend, auction spend, and remaining purse reconcile cleanly.',
      });
    }
  }

  let status: MiniSquadComplianceStatus;
  if (errors.length > 0) {
    status = 'INVALID';
  } else if (pendingRules.length > 0) {
    status = 'PENDING_OFFICIAL_VERIFICATION';
  } else {
    status = 'VALID';
  }

  return { status, ruleChecks, errors, pendingRules };
}

function buildRetainedEntry(
  item: BoughtPlayer,
  configOrigin: MiniAuctionConfigOrigin
): MiniEvaluationRetainedPlayer {
  const raw = getMini2027RawPlayerById(item.player_id);
  const country = raw?.country || item.player?.country || item.player?.nationality || 'Unknown';
  const spec = resolveSpecialismCategory(raw?.specialism || item.player?.role);
  const retentionPriceInr =
    item.retention_price !== undefined && item.retention_price !== null
      ? Math.round(item.retention_price)
      : null;

  return {
    playerId: item.player_id,
    fullName: raw?.fullName || item.player?.name || item.player_id,
    country,
    specialism: spec.label,
    isOverseas: item.is_overseas ?? resolveCountryClassification(country) === 'OVERSEAS',
    retentionPriceInr,
    retentionCategory: item.retention_category || 'RETAINED',
    retentionStatus:
      configOrigin === 'VERIFIED_OFFICIAL'
        ? 'VERIFIED_RETAINED'
        : configOrigin === 'TEST_ONLY'
          ? 'TEST_ONLY_RETAINED'
          : 'PENDING_VERIFICATION',
    player: item.player,
  };
}

function buildPurchaseEntry(
  item: BoughtPlayer,
  completedMeta?: MiniCompletedBidInput,
  fallbackSequence?: number
): MiniEvaluationAuctionPurchase {
  const raw = getMini2027RawPlayerById(item.player_id);
  const country = raw?.country || item.player?.country || item.player?.nationality || 'Unknown';
  const spec = resolveSpecialismCategory(raw?.specialism || item.player?.role);
  const basePriceInr = Math.round(
    raw?.basePriceInr ?? item.player?.base_price ?? 0
  );
  const finalPriceInr = Math.round(
    completedMeta?.final_price ?? item.bought_for ?? item.purchase_price ?? 0
  );

  return {
    playerId: item.player_id,
    fullName: raw?.fullName || item.player?.name || item.player_id,
    country,
    specialism: spec.label,
    isOverseas: resolveCountryClassification(country) === 'OVERSEAS',
    basePriceInr,
    finalPriceInr,
    auctionSet: raw?.auctionSet ?? null,
    auctionSetNumber: raw?.auctionSetNumber ?? null,
    auctionListNumber: raw?.auctionListNumber ?? null,
    purchaseStatus: 'SOLD',
    bidsCount: completedMeta?.bids_count ?? 1,
    roundNumber: completedMeta?.round_number ?? 1,
    player: item.player,
  };
}

/**
 * Computes the complete, deterministic IPL 2027 Mini Auction Final Evaluation
 * directly from authoritative room state and Phase 3 datasets.
 */
export function computeMiniAuctionEvaluation(
  input: ComputeMiniEvaluationInput
): MiniAuctionFinalEvaluation {
  const participants = Array.isArray(input.participants) ? input.participants : [];
  const miniState = input.miniState ?? null;
  const configOrigin: MiniAuctionConfigOrigin =
    miniState?.configOrigin || input.settings?.mini_auction_config?.configOrigin || 'PENDING_OFFICIAL';
  const rules = miniState?.rules || input.settings?.mini_auction_config?.rules || null;

  const participantById = new Map<string, Participant>();
  const managerByFranchiseId = new Map<string, Participant>();

  for (const p of participants) {
    participantById.set(p.id, p);
    if (!p.is_spectator && p.role !== 'spectator' && p.franchise) {
      const fKey = (p.franchise.id || p.franchise.short_code || '').toLowerCase();
      if (fKey && !managerByFranchiseId.has(fKey)) {
        managerByFranchiseId.set(fKey, p);
      }
      if (p.franchise.short_code) {
        const codeKey = p.franchise.short_code.toLowerCase();
        if (!managerByFranchiseId.has(codeKey)) {
          managerByFranchiseId.set(codeKey, p);
        }
      }
    }
  }

  // Deduplicate completed auction sales by player_id
  const completedByPlayerId = new Map<string, MiniCompletedBidInput>();
  const bidCountsByPlayerId = new Map<string, number>();

  if (Array.isArray(input.bidEvents)) {
    for (const ev of input.bidEvents) {
      if (ev.player_id) {
        bidCountsByPlayerId.set(ev.player_id, (bidCountsByPlayerId.get(ev.player_id) || 0) + 1);
      }
    }
  }

  for (const cb of input.allCompletedBids || []) {
    if (!cb?.player_id) continue;
    completedByPlayerId.set(cb.player_id, cb);
    if (cb.bids_count) {
      const prev = bidCountsByPlayerId.get(cb.player_id) || 0;
      if (cb.bids_count > prev) bidCountsByPlayerId.set(cb.player_id, cb.bids_count);
    }
  }

  // First pass: collect raw retained & auction purchase items per official franchise
  // to detect any cross-franchise duplicate allocations cleanly.
  const ownerMap = new Map<string, Set<string>>();
  const franchiseRawRecords: Array<{
    fReg: (typeof IPL_2027_MINI_FRANCHISES)[number];
    fState: MiniAuctionFranchiseState | undefined;
    manager: Participant | null;
    retainedItems: BoughtPlayer[];
    purchaseItems: BoughtPlayer[];
  }> = [];

  for (const fReg of IPL_2027_MINI_FRANCHISES) {
    const fState = miniState?.franchises?.[fReg.franchiseId];
    const manager =
      managerByFranchiseId.get(fReg.franchiseId.toLowerCase()) ||
      managerByFranchiseId.get(fReg.shortCode.toLowerCase()) ||
      null;

    // Prefer miniState's canonical separation; fall back safely to participant.squad if needed
    const retainedItems: BoughtPlayer[] = fState
      ? [...(fState.retainedPlayers || [])]
      : (manager?.squad || []).filter(item => item.is_retained === true);

    const purchaseItems: BoughtPlayer[] = fState
      ? [...(fState.auctionPurchases || [])]
      : (manager?.squad || []).filter(item => item.is_retained !== true);

    for (const item of [...retainedItems, ...purchaseItems]) {
      if (!item?.player_id) continue;
      if (!ownerMap.has(item.player_id)) {
        ownerMap.set(item.player_id, new Set());
      }
      ownerMap.get(item.player_id)!.add(fReg.franchiseId);
    }

    franchiseRawRecords.push({
      fReg,
      fState,
      manager,
      retainedItems,
      purchaseItems,
    });
  }

  const duplicateCrossFranchisePlayerIds = new Set<string>();
  for (const [pid, owners] of ownerMap.entries()) {
    if (owners.size > 1) {
      duplicateCrossFranchisePlayerIds.add(pid);
    }
  }

  const franchiseSummaries: MiniFranchiseFinalSummary[] = [];
  const allErrors: string[] = [];
  const allPendingSet = new Set<string>();
  const allValidSet = new Set<string>();
  const soldPlayerIdsSet = new Set<string>(miniState?.soldPlayerIds || []);
  const retainedPlayerIdsSet = new Set<string>(miniState?.retainedPlayerIds || []);

  let totalAuctionExpenditureInr = 0;
  let totalPlayersSold = 0;
  let totalRetainedPlayers = 0;

  for (const rec of franchiseRawRecords) {
    const { fReg, fState, manager, retainedItems, purchaseItems } = rec;

    const retainedPlayers = retainedItems.map(item => {
      retainedPlayerIdsSet.add(item.player_id);
      return buildRetainedEntry(item, configOrigin);
    });

    const auctionPurchases = purchaseItems.map((item, idx) => {
      soldPlayerIdsSet.add(item.player_id);
      return buildPurchaseEntry(item, completedByPlayerId.get(item.player_id), idx + 1);
    });

    const composition = computeComposition(retainedPlayers, auctionPurchases);
    const auctionExpenditureInr = auctionPurchases.reduce((sum, p) => sum + p.finalPriceInr, 0);

    const initialPurseInr =
      fState?.initialPurse !== undefined ? fState.initialPurse : (manager?.initial_purse ?? null);

    // Retention expenditure: use verified/test value when available, otherwise null (never invent 0)
    const retentionExpenditureInr =
      fState?.retentionExpenditure !== undefined
        ? fState.retentionExpenditure
        : manager?.retention_expenditure !== undefined
          ? manager.retention_expenditure
          : null;

    const totalExpenditureInr =
      retentionExpenditureInr !== null
        ? retentionExpenditureInr + auctionExpenditureInr
        : null;

    const remainingPurseInr =
      initialPurseInr !== null && retentionExpenditureInr !== null
        ? initialPurseInr - retentionExpenditureInr - auctionExpenditureInr
        : fState?.remainingPurse !== undefined
          ? fState.remainingPurse
          : null;

    const maxSquad = rules?.maxSquadSize ?? null;
    const availableSquadSlots =
      maxSquad !== null ? Math.max(0, maxSquad - composition.totalPlayers) : null;

    const validation = validateMiniAuctionFinalSquad({
      franchiseId: fReg.franchiseId,
      franchiseName: fReg.name,
      shortCode: fReg.shortCode,
      rules,
      configOrigin,
      initialPurseInr,
      retentionExpenditureInr,
      auctionExpenditureInr,
      remainingPurseInr,
      reportedRemainingPurseInr: fState?.remainingPurse ?? null,
      reportedAvailableSlots: fState?.availableSquadSlots ?? null,
      retainedPlayers,
      auctionPurchases,
      composition,
      duplicateCrossFranchisePlayerIds,
    });

    allErrors.push(...validation.errors);
    for (const pMsg of validation.pendingRules) allPendingSet.add(pMsg);
    for (const rc of validation.ruleChecks) {
      if (rc.status === 'VALID') allValidSet.add(rc.label);
    }

    totalAuctionExpenditureInr += auctionExpenditureInr;
    totalPlayersSold += auctionPurchases.length;
    totalRetainedPlayers += retainedPlayers.length;

    franchiseSummaries.push({
      franchiseId: fReg.franchiseId,
      franchiseName: fReg.name,
      shortCode: fReg.shortCode,
      color: fReg.color,
      secondaryColor: fReg.secondaryColor,
      logoReference: { ...fReg.logoReference },
      managerId: manager?.id ?? null,
      managerName: manager?.display_name ?? null,
      hasActiveManager: Boolean(manager && isActiveMiniAuctionManager(manager)),
      initialPurseInr,
      retentionExpenditureInr,
      retentionAdjustmentInr: fState?.retentionAdjustmentInr ?? null,
      auctionExpenditureInr,
      totalExpenditureInr,
      remainingPurseInr,
      totalSquadSize: composition.totalPlayers,
      retainedCount: composition.retainedCount,
      purchasedCount: composition.purchasedCount,
      indianPlayerCount: composition.indianPlayers,
      overseasPlayerCount: composition.overseasPlayers,
      availableSquadSlots,
      retainedPlayers,
      auctionPurchases,
      composition,
      complianceStatus: validation.status,
      ruleChecks: validation.ruleChecks,
      complianceErrors: validation.errors,
      pendingRules: validation.pendingRules,
    });
  }

  // Build deduplicated final unsold list (excluding any sold/retained player)
  const unsoldPlayers: MiniAuctionUnsoldEntry[] = [];
  const seenUnsoldIds = new Set<string>();
  const rawUnsoldSources: (Player | string)[] = [
    ...(input.unsoldPool || []),
    ...(miniState?.unsoldPlayerIds || []),
  ];

  for (const item of rawUnsoldSources) {
    const pid = typeof item === 'string' ? item : item?.id;
    if (!pid || seenUnsoldIds.has(pid)) continue;
    if (soldPlayerIdsSet.has(pid) || retainedPlayerIdsSet.has(pid)) continue;
    seenUnsoldIds.add(pid);

    const raw = getMini2027RawPlayerById(pid);
    const playerObj = typeof item === 'object' ? item : getMini2027PlayerById(pid);
    const spec = resolveSpecialismCategory(raw?.specialism || playerObj?.role);

    unsoldPlayers.push({
      playerId: pid,
      playerName: raw?.fullName || playerObj?.name || pid,
      specialism: spec.label,
      country: raw?.country || playerObj?.country || playerObj?.nationality || 'Unknown',
      basePriceInr: Math.round(raw?.basePriceInr ?? playerObj?.base_price ?? 0),
      auctionSet: raw?.auctionSet ?? null,
      auctionSetNumber: raw?.auctionSetNumber ?? null,
      auctionListNumber: raw?.auctionListNumber ?? null,
      status: 'UNSOLD',
    });
  }

  // Build deduplicated chronological auction history (auction purchases + final unsold)
  const auctionHistory: MiniAuctionHistoryEntry[] = [];
  const seenHistoryIds = new Set<string>();

  const summaryByManagerId = new Map<string, MiniFranchiseFinalSummary>();
  for (const fs of franchiseSummaries) {
    if (fs.managerId) summaryByManagerId.set(fs.managerId, fs);
  }

  const orderedCompleted = [...completedByPlayerId.values()].sort(
    (a, b) => (a.sequence_number ?? 0) - (b.sequence_number ?? 0)
  );

  let seqCounter = 1;
  for (const cb of orderedCompleted) {
    if (!cb.player_id || seenHistoryIds.has(cb.player_id)) continue;
    seenHistoryIds.add(cb.player_id);

    const raw = getMini2027RawPlayerById(cb.player_id);
    const mgr = participantById.get(cb.winner_id) || null;
    const fSummary =
      summaryByManagerId.get(cb.winner_id) ||
      (mgr?.franchise?.id
        ? franchiseSummaries.find(f => f.franchiseId === mgr.franchise!.id.toLowerCase()) || null
        : null);
    const spec = resolveSpecialismCategory(raw?.specialism || cb.player?.role);

    auctionHistory.push({
      sequence: cb.sequence_number || seqCounter,
      playerId: cb.player_id,
      playerName: raw?.fullName || cb.player?.name || cb.player_id,
      specialism: spec.label,
      country: raw?.country || cb.player?.country || cb.player?.nationality || 'Unknown',
      franchiseId: fSummary?.franchiseId ?? mgr?.franchise?.id ?? null,
      franchiseName: fSummary?.franchiseName ?? mgr?.franchise?.name ?? null,
      franchiseShortCode: fSummary?.shortCode ?? mgr?.franchise?.short_code ?? null,
      franchiseColor: fSummary?.color ?? mgr?.franchise?.color ?? null,
      winningManagerId: cb.winner_id || null,
      winningManagerName: mgr?.display_name ?? fSummary?.managerName ?? null,
      basePriceInr: Math.round(raw?.basePriceInr ?? cb.player?.base_price ?? 0),
      finalSalePriceInr: Math.round(cb.final_price),
      auctionSet: raw?.auctionSet ?? null,
      auctionSetNumber: raw?.auctionSetNumber ?? null,
      auctionListNumber: raw?.auctionListNumber ?? null,
      status: 'SOLD',
      roundNumber: cb.round_number ?? 1,
      bidsCount: bidCountsByPlayerId.get(cb.player_id) || cb.bids_count || 1,
    });
    seqCounter += 1;
  }

  // Include any purchase from franchise records missing in allCompletedBids (e.g. partial snapshot recovery)
  for (const fs of franchiseSummaries) {
    for (const purchase of fs.auctionPurchases) {
      if (seenHistoryIds.has(purchase.playerId)) continue;
      seenHistoryIds.add(purchase.playerId);
      auctionHistory.push({
        sequence: seqCounter,
        playerId: purchase.playerId,
        playerName: purchase.fullName,
        specialism: purchase.specialism,
        country: purchase.country,
        franchiseId: fs.franchiseId,
        franchiseName: fs.franchiseName,
        franchiseShortCode: fs.shortCode,
        franchiseColor: fs.color,
        winningManagerId: fs.managerId,
        winningManagerName: fs.managerName,
        basePriceInr: purchase.basePriceInr,
        finalSalePriceInr: purchase.finalPriceInr,
        auctionSet: purchase.auctionSet,
        auctionSetNumber: purchase.auctionSetNumber,
        auctionListNumber: purchase.auctionListNumber,
        status: 'SOLD',
        roundNumber: purchase.roundNumber,
        bidsCount: purchase.bidsCount,
      });
      seqCounter += 1;
    }
  }

  // Append final unsold players cleanly
  for (const u of unsoldPlayers) {
    if (seenHistoryIds.has(u.playerId)) continue;
    seenHistoryIds.add(u.playerId);
    auctionHistory.push({
      sequence: seqCounter,
      playerId: u.playerId,
      playerName: u.playerName,
      specialism: u.specialism,
      country: u.country,
      franchiseId: null,
      franchiseName: null,
      franchiseShortCode: null,
      franchiseColor: null,
      winningManagerId: null,
      winningManagerName: null,
      basePriceInr: u.basePriceInr,
      finalSalePriceInr: 0,
      auctionSet: u.auctionSet,
      auctionSetNumber: u.auctionSetNumber,
      auctionListNumber: u.auctionListNumber,
      status: 'UNSOLD',
      roundNumber: 2,
      bidsCount: bidCountsByPlayerId.get(u.playerId) || 0,
    });
    seqCounter += 1;
  }

  let overallStatus: MiniSquadComplianceStatus;
  if (allErrors.length > 0 || duplicateCrossFranchisePlayerIds.size > 0) {
    overallStatus = 'INVALID';
  } else if (allPendingSet.size > 0 || configOrigin !== 'VERIFIED_OFFICIAL') {
    overallStatus = 'PENDING_OFFICIAL_VERIFICATION';
  } else {
    overallStatus = 'VALID';
  }

  const completedAt = input.completedAt ?? Date.now();
  const startedAt = input.startedAt ?? null;
  const durationMs =
    startedAt !== null && completedAt >= startedAt ? completedAt - startedAt : null;

  return {
    format: 'IPL_2027_MINI',
    roomCode: input.roomCode.toUpperCase(),
    roomName: input.roomName || 'IPL 2027 Mini Auction',
    configOrigin,
    status: input.status || 'completed',
    completedAt,
    startedAt,
    durationMs,
    totalFranchises: IPL_2027_MINI_FRANCHISES.length,
    activeManagersCount: franchiseSummaries.filter(f => f.hasActiveManager).length,
    totalPlayersSold,
    totalPlayersUnsold: unsoldPlayers.length,
    totalRetainedPlayers,
    totalAuctionExpenditureInr,
    franchises: franchiseSummaries,
    auctionHistory,
    unsoldPlayers,
    globalValidation: {
      overallStatus,
      duplicatePlayerIds: Array.from(duplicateCrossFranchisePlayerIds),
      errors: Array.from(new Set(allErrors)),
      pendingOfficialRules: Array.from(allPendingSet),
      validChecks: Array.from(allValidSet),
    },
  };
}
