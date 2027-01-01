/**
 * Shared IPL Playing XI Rules & Validation
 * ----------------------------------------
 * Pure, server-reusable rules used by the three new IPL-only game modes:
 *   1. 14-0 Auction Challenge
 *   2. AI Auction Challenge (upcoming)
 *   3. Random Pick Draft (upcoming)
 *
 * Strictly uses the canonical 274-player IPL dataset (`ALL_PLAYERS` from
 * `src/shared/player-data.ts`). Does NOT mix with the 282-player IPL 2027 Mini
 * dataset and does NOT modify existing Mega / Mini / PKL validation logic.
 */

import { BoughtPlayer, Participant, Player, RoomSettings } from './types';
import { formatCurrency, MIN_RESERVE_PER_SLOT_IPL } from './constants';
import { calculate5PillarSquadScore, normalizeRoleToCode } from './scoring';

export const XI_SQUAD_SIZE = 11;
export const XI_MAX_OVERSEAS = 4;
export const XI_MIN_WICKETKEEPERS = 1;
export const XI_DEFAULT_PURSE = 100_00_00_000; // ₹100 Crore
export const XI_MIN_RESERVE_PER_SLOT = MIN_RESERVE_PER_SLOT_IPL; // ₹20 Lakhs

export interface XiSquadComposition {
  total: number;
  overseas: number;
  indian: number;
  wk: number;
  bat: number;
  bowl: number;
  ar: number;
  remainingSlots: number;
  remainingOverseasSlots: number;
  needsWicketkeeper: boolean;
}

export interface XiValidationResult {
  valid: boolean;
  reason?: string;
  code?:
    | 'SQUAD_FULL'
    | 'DUPLICATE_PLAYER'
    | 'OVERSEAS_LIMIT'
    | 'WK_REQUIRED'
    | 'INSUFFICIENT_PURSE'
    | 'RESERVE_VIOLATION';
  minReserveRequired?: number;
}

export interface XiPoolContext {
  /** Lowest base price among still-available wicketkeepers in the pool (for tighter WK reserve protection). */
  minAvailableWkPrice?: number;
  /** Lowest base price among still-available Indian non-WK players in the pool. */
  minAvailableIndianPrice?: number;
}

export interface XiPoolValidationResult {
  valid: boolean;
  reason?: string;
  stats: {
    totalPlayers: number;
    indianPlayers: number;
    overseasPlayers: number;
    wicketkeepers: number;
    batters: number;
    bowlers: number;
    allRounders: number;
    requiredTotal: number;
    requiredIndianMin: number;
    requiredWicketkeepersMin: number;
  };
}

export interface XiScoreBreakdown {
  total_score: number;
  individual_performance_score: number;
  batting_strength_score: number;
  bowling_strength_score: number;
  allrounder_strength_score: number;
  squad_balance_score: number;
  strengths: string[];
  weaknesses: string[];
  composition: XiSquadComposition;
  scoring_version: string;
}

export function isPlayerOverseas(player: Pick<Player, 'country' | 'nationality'>): boolean {
  const country = (player.country || player.nationality || '').trim().toLowerCase();
  if (!country) return false;
  return country !== 'india';
}

export function isPlayerWicketkeeper(player: Pick<Player, 'role'>): boolean {
  return normalizeRoleToCode(player.role) === 'WK';
}

export function getPlayerRating(player: Pick<Player, 'player_points' | 'stats_2026' | 'tier'>): number {
  if (typeof player.player_points === 'number' && Number.isFinite(player.player_points) && player.player_points > 0) {
    return player.player_points;
  }
  if (typeof player.stats_2026?.player_points === 'number' && player.stats_2026.player_points > 0) {
    return player.stats_2026.player_points;
  }
  return player.tier === 'A' ? 680 : player.tier === 'B' ? 450 : 250;
}

export function countSquadComposition(squad: readonly BoughtPlayer[]): XiSquadComposition {
  let overseas = 0;
  let indian = 0;
  let wk = 0;
  let bat = 0;
  let bowl = 0;
  let ar = 0;

  for (const item of squad) {
    const p = item.player;
    if (isPlayerOverseas(p)) {
      overseas++;
    } else {
      indian++;
    }
    const code = normalizeRoleToCode(p.role);
    if (code === 'WK') wk++;
    else if (code === 'BAT') bat++;
    else if (code === 'BOWL') bowl++;
    else if (code === 'AR') ar++;
    else bat++;
  }

  const total = squad.length;
  return {
    total,
    overseas,
    indian,
    wk,
    bat,
    bowl,
    ar,
    remainingSlots: Math.max(0, XI_SQUAD_SIZE - total),
    remainingOverseasSlots: Math.max(0, XI_MAX_OVERSEAS - overseas),
    needsWicketkeeper: wk < XI_MIN_WICKETKEEPERS,
  };
}

/**
 * Validates whether a player pool has enough eligible players so every participant
 * can legally complete an 11-player squad (max 4 overseas, min 1 WK, min 7 Indian).
 */
export function validateXiPlayerPool(
  pool: readonly Player[],
  participantCount: number
): XiPoolValidationResult {
  const uniquePlayers = new Map<string, Player>();
  for (const p of pool) {
    if (p && p.id && !uniquePlayers.has(p.id)) {
      uniquePlayers.set(p.id, p);
    }
  }

  let indianPlayers = 0;
  let overseasPlayers = 0;
  let wicketkeepers = 0;
  let batters = 0;
  let bowlers = 0;
  let allRounders = 0;

  for (const p of uniquePlayers.values()) {
    if (isPlayerOverseas(p)) overseasPlayers++;
    else indianPlayers++;

    const code = normalizeRoleToCode(p.role);
    if (code === 'WK') wicketkeepers++;
    else if (code === 'BAT') batters++;
    else if (code === 'BOWL') bowlers++;
    else if (code === 'AR') allRounders++;
    else batters++;
  }

  const safeCount = Math.max(0, Math.floor(participantCount));
  const requiredTotal = safeCount * XI_SQUAD_SIZE;
  const requiredIndianMin = safeCount * (XI_SQUAD_SIZE - XI_MAX_OVERSEAS);
  const requiredWicketkeepersMin = safeCount * XI_MIN_WICKETKEEPERS;

  const stats = {
    totalPlayers: uniquePlayers.size,
    indianPlayers,
    overseasPlayers,
    wicketkeepers,
    batters,
    bowlers,
    allRounders,
    requiredTotal,
    requiredIndianMin,
    requiredWicketkeepersMin,
  };

  if (safeCount < 1) {
    return { valid: false, reason: 'At least 1 participant is required.', stats };
  }
  if (stats.totalPlayers < requiredTotal) {
    return {
      valid: false,
      reason: `Insufficient player pool: need at least ${requiredTotal} unique players for ${safeCount} teams (${stats.totalPlayers} available).`,
      stats,
    };
  }
  if (stats.indianPlayers < requiredIndianMin) {
    return {
      valid: false,
      reason: `Insufficient Indian players: need at least ${requiredIndianMin} Indian players for ${safeCount} teams (${stats.indianPlayers} available).`,
      stats,
    };
  }
  if (stats.wicketkeepers < requiredWicketkeepersMin) {
    return {
      valid: false,
      reason: `Insufficient wicketkeepers: need at least ${requiredWicketkeepersMin} wicketkeepers for ${safeCount} teams (${stats.wicketkeepers} available).`,
      stats,
    };
  }

  return { valid: true, stats };
}

/**
 * Computes minimum reserve purse a squad must retain AFTER purchasing one player
 * at `candidate`, accounting for empty slots and the minimum WK requirement.
 */
export function computeMinReserveAfterPurchase(
  squadAfterCount: number,
  wkAfterCount: number,
  overseasAfterCount: number,
  poolContext?: XiPoolContext
): number {
  const remainingSlotsAfter = Math.max(0, XI_SQUAD_SIZE - squadAfterCount);
  if (remainingSlotsAfter === 0) return 0;

  const slotFloor = XI_MIN_RESERVE_PER_SLOT;
  const indianFloor = Math.max(slotFloor, poolContext?.minAvailableIndianPrice ?? slotFloor);
  const wkFloor = Math.max(slotFloor, poolContext?.minAvailableWkPrice ?? slotFloor);

  // If overseas cap is already hit, every remaining slot must be an Indian player.
  const perRegularSlot = overseasAfterCount >= XI_MAX_OVERSEAS ? indianFloor : slotFloor;

  if (wkAfterCount < XI_MIN_WICKETKEEPERS) {
    return wkFloor + (remainingSlotsAfter - 1) * perRegularSlot;
  }
  return remainingSlotsAfter * perRegularSlot;
}

/**
 * Computes maximum affordable bid/price for a candidate player while preserving
 * enough money to legally fill all remaining empty squad slots.
 */
export function computeMaxAffordableXiPrice(
  squad: readonly BoughtPlayer[],
  purseRemaining: number,
  candidate: Player,
  poolContext?: XiPoolContext
): number {
  if (squad.length >= XI_SQUAD_SIZE) return 0;
  const comp = countSquadComposition(squad);
  const candidateIsWk = isPlayerWicketkeeper(candidate);
  const candidateIsOverseas = isPlayerOverseas(candidate);

  const reserveAfter = computeMinReserveAfterPurchase(
    comp.total + 1,
    comp.wk + (candidateIsWk ? 1 : 0),
    comp.overseas + (candidateIsOverseas ? 1 : 0),
    poolContext
  );

  return Math.max(0, purseRemaining - reserveAfter);
}

/**
 * Validates whether adding `candidate` at `price` to `squad` keeps the squad
 * strictly legal and completable within `purseRemaining`.
 */
export function validateXiPlayerAddition(
  squad: readonly BoughtPlayer[],
  purseRemaining: number,
  candidate: Player,
  price: number,
  poolContext?: XiPoolContext
): XiValidationResult {
  const comp = countSquadComposition(squad);

  if (comp.total >= XI_SQUAD_SIZE) {
    return {
      valid: false,
      code: 'SQUAD_FULL',
      reason: `Your Playing XI is already complete (${XI_SQUAD_SIZE}/${XI_SQUAD_SIZE}).`,
    };
  }

  if (squad.some((item) => item.player_id === candidate.id || item.player.id === candidate.id)) {
    return {
      valid: false,
      code: 'DUPLICATE_PLAYER',
      reason: `${candidate.name} is already in your squad.`,
    };
  }

  const candidateIsOverseas = isPlayerOverseas(candidate);
  if (candidateIsOverseas && comp.overseas >= XI_MAX_OVERSEAS) {
    return {
      valid: false,
      code: 'OVERSEAS_LIMIT',
      reason: `Overseas limit reached (${XI_MAX_OVERSEAS}/${XI_MAX_OVERSEAS}). Only Indian players allowed.`,
    };
  }

  const candidateIsWk = isPlayerWicketkeeper(candidate);
  const remainingSlotsAfter = XI_SQUAD_SIZE - (comp.total + 1);
  const wkAfter = comp.wk + (candidateIsWk ? 1 : 0);

  // If this would fill the very last empty slot and still no wicketkeeper, reject!
  if (remainingSlotsAfter === 0 && wkAfter < XI_MIN_WICKETKEEPERS) {
    return {
      valid: false,
      code: 'WK_REQUIRED',
      reason: `Wicketkeeper required: your final slot must be a Wicketkeeper (min ${XI_MIN_WICKETKEEPERS}).`,
    };
  }

  if (!Number.isFinite(price) || price < 0) {
    return {
      valid: false,
      code: 'INSUFFICIENT_PURSE',
      reason: 'Invalid purchase price.',
    };
  }

  if (price > purseRemaining) {
    return {
      valid: false,
      code: 'INSUFFICIENT_PURSE',
      reason: `Not enough purse: ${formatCurrency(purseRemaining)} remaining.`,
    };
  }

  const minReserveNeeded = computeMinReserveAfterPurchase(
    comp.total + 1,
    wkAfter,
    comp.overseas + (candidateIsOverseas ? 1 : 0),
    poolContext
  );
  const purseAfter = purseRemaining - price;

  if (purseAfter < minReserveNeeded) {
    return {
      valid: false,
      code: 'RESERVE_VIOLATION',
      minReserveRequired: minReserveNeeded,
      reason: `Reserve rule: keep at least ${formatCurrency(minReserveNeeded)} for your remaining ${remainingSlotsAfter} empty slot${remainingSlotsAfter === 1 ? '' : 's'}${wkAfter < XI_MIN_WICKETKEEPERS ? ' (including 1 WK)' : ''}.`,
    };
  }

  return { valid: true, minReserveRequired: minReserveNeeded };
}

/**
 * Validates a finalized 11-player squad for eligibility.
 */
export function validateCompletedXi(
  squad: readonly BoughtPlayer[],
  purseRemaining: number
): { valid: boolean; errors: string[]; composition: XiSquadComposition } {
  const errors: string[] = [];
  const composition = countSquadComposition(squad);
  const seen = new Set<string>();

  for (const item of squad) {
    const id = item.player_id || item.player.id;
    if (seen.has(id)) {
      errors.push(`Duplicate player in squad: ${item.player.name}.`);
    }
    seen.add(id);
  }

  if (composition.total !== XI_SQUAD_SIZE) {
    errors.push(`Squad must have exactly ${XI_SQUAD_SIZE} players (has ${composition.total}).`);
  }
  if (composition.overseas > XI_MAX_OVERSEAS) {
    errors.push(`Squad exceeds maximum of ${XI_MAX_OVERSEAS} overseas players (has ${composition.overseas}).`);
  }
  if (composition.wk < XI_MIN_WICKETKEEPERS) {
    errors.push(`Squad requires at least ${XI_MIN_WICKETKEEPERS} wicketkeeper (has ${composition.wk}).`);
  }
  if (purseRemaining < 0) {
    errors.push(`Negative purse balance (${formatCurrency(purseRemaining)}).`);
  }

  return { valid: errors.length === 0, errors, composition };
}

/**
 * Builds a `XiPoolContext` from remaining unallocated players so reserve checks
 * accurately reflect cheapest remaining WK / Indian players.
 */
export function buildXiPoolContext(remainingPool: readonly Player[]): XiPoolContext {
  let minAvailableWkPrice = Infinity;
  let minAvailableIndianPrice = Infinity;

  for (const p of remainingPool) {
    if (isPlayerWicketkeeper(p) && p.base_price < minAvailableWkPrice) {
      minAvailableWkPrice = p.base_price;
    }
    if (!isPlayerOverseas(p) && p.base_price < minAvailableIndianPrice) {
      minAvailableIndianPrice = p.base_price;
    }
  }

  return {
    minAvailableWkPrice: Number.isFinite(minAvailableWkPrice) ? minAvailableWkPrice : XI_MIN_RESERVE_PER_SLOT,
    minAvailableIndianPrice: Number.isFinite(minAvailableIndianPrice) ? minAvailableIndianPrice : XI_MIN_RESERVE_PER_SLOT,
  };
}

/**
 * Scores an 11-player IPL squad by reusing the existing `calculate5PillarSquadScore`
 * engine as the foundation and layering the strict 11-player / max-4-overseas rules.
 */
export function scoreCompletedXi(
  squad: readonly BoughtPlayer[],
  purseRemaining: number,
  startingPurse: number = XI_DEFAULT_PURSE
): XiScoreBreakdown {
  const composition = countSquadComposition(squad);
  const pseudoParticipant: Participant = {
    id: 'xi-eval',
    room_code: 'XI',
    display_name: 'XI',
    is_host: false,
    is_connected: true,
    last_active: Date.now(),
    franchise: null,
    purse_remaining: purseRemaining,
    squad: [...squad],
    has_withdrawn_current: false,
  };
  const pseudoSettings: RoomSettings = {
    purse: startingPurse,
    squad_size: XI_SQUAD_SIZE,
    timer_seconds: 15,
    order_type: 'random',
    accelerated_round: false,
    selected_player_ids: [],
    sport_type: 'IPL',
  };

  const base = calculate5PillarSquadScore(pseudoParticipant, pseudoSettings);
  const strengths = [...base.strengths];
  const weaknesses = [...base.weaknesses];

  // Apply strict XI composition rules on top of the 5-pillar balance score
  let balanceScore = base.squad_balance_score;
  if (composition.overseas > XI_MAX_OVERSEAS) {
    balanceScore = Math.max(1, balanceScore - 4);
    weaknesses.push(
      `XI Rule violation: ${composition.overseas}/${XI_MAX_OVERSEAS} overseas players exceeded.`
    );
  } else if (composition.overseas >= 3 && composition.overseas <= XI_MAX_OVERSEAS) {
    strengths.push(
      `Strong overseas core: ${composition.overseas}/${XI_MAX_OVERSEAS} overseas slots utilized.`
    );
  }

  if (composition.total !== XI_SQUAD_SIZE) {
    balanceScore = Math.max(1, balanceScore - 3);
    weaknesses.push(`Incomplete Playing XI: ${composition.total}/${XI_SQUAD_SIZE} players.`);
  }

  const adjustedBalance = Number(Math.min(10, Math.max(1, balanceScore)).toFixed(1));
  const totalScore = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        base.individual_performance_score +
          base.batting_strength_score +
          base.bowling_strength_score +
          base.allrounder_strength_score +
          adjustedBalance
      )
    )
  );

  return {
    total_score: totalScore,
    individual_performance_score: base.individual_performance_score,
    batting_strength_score: base.batting_strength_score,
    bowling_strength_score: base.bowling_strength_score,
    allrounder_strength_score: base.allrounder_strength_score,
    squad_balance_score: adjustedBalance,
    strengths,
    weaknesses,
    composition,
    scoring_version: '2026.1-xi-5pillar',
  };
}
