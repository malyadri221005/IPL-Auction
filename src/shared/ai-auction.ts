/**
 * AI Auction Challenge — Shared Domain Engine & Bot Strategies
 * ------------------------------------------------------------
 * Solo IPL-only live auction against 1–9 computer-controlled franchises.
 *
 * Strictly reuses:
 *   - Canonical 274-player IPL dataset (`ALL_PLAYERS`)
 *   - Shared XI squad rules from Feature 1 (`src/shared/ipl-xi-rules.ts`)
 *   - Existing 5-pillar scoring engine (`calculate5PillarSquadScore` via `scoreCompletedXi`)
 *   - Existing bid increments & currency formatting (`src/shared/constants.ts`)
 *
 * No external AI APIs. Pure deterministic TypeScript valuation + controlled randomness.
 */

import { BoughtPlayer, Player } from './types';
import { BID_INCREMENTS, OFFICIAL_IPL_FRANCHISES, formatCurrency } from './constants';
import { normalizeRoleToCode } from './scoring';
import {
  XI_DEFAULT_PURSE,
  XI_MAX_OVERSEAS,
  XI_MIN_WICKETKEEPERS,
  XI_SQUAD_SIZE,
  XiPoolContext,
  XiScoreBreakdown,
  XiSquadComposition,
  computeMaxAffordableXiPrice,
  countSquadComposition,
  getPlayerRating,
  isPlayerOverseas,
  isPlayerWicketkeeper,
  scoreCompletedXi,
  validateXiPlayerAddition,
} from './ipl-xi-rules';

export type BotPersonality = 'STAR_CHASER' | 'BARGAIN_HUNTER' | 'BALANCED_BUILDER';
export type AiBotMixMode = 'MIXED' | BotPersonality;
export type AiAuctionPhase =
  | 'lobby'
  | 'bidding'
  | 'sold'
  | 'unsold'
  | 'paused'
  | 'completed';

export const AI_MIN_BOTS = 1;
export const AI_MAX_BOTS = 9;
export const AI_DEFAULT_BOTS = 5;
export const AI_DEFAULT_TIMER_SECONDS = 12;
export const AI_MIN_TIMER_SECONDS = 6;
export const AI_MAX_TIMER_SECONDS = 25;
export const AI_MIN_PURSE = 50_00_00_000; // ₹50 Cr
export const AI_MAX_PURSE = 150_00_00_000; // ₹150 Cr
export const AI_MAX_UNSOLD_CYCLES = 2;
export const AI_BID_INCREMENTS = BID_INCREMENTS;
export const AI_BID_STEP = 25_00_000; // ₹25 Lakhs
export const AI_POOL_DATASET = 'IPL_2026_MEGA_CANONICAL_274' as const;

export const AI_PURSE_PRESETS = [
  { label: '₹80 Cr', value: 80_00_00_000 },
  { label: '₹100 Cr', value: 100_00_00_000 },
  { label: '₹120 Cr', value: 120_00_00_000 },
  { label: '₹150 Cr', value: 150_00_00_000 },
] as const;

export interface BotPersonalityProfile {
  id: BotPersonality;
  name: string;
  shortLabel: string;
  accentColor: string;
  badgeClass: string;
  description: string;
  minDelayMs: number;
  maxDelayMs: number;
  baseValueMultiplier: number;
  starBonusThreshold: number;
  starBonusMultiplier: number;
  bargainBonusMultiplier: number;
  maxSinglePlayerPurseShare: number;
  biddingWarWillingness: number; // 0..1
}

export const BOT_PERSONALITY_PROFILES: Record<BotPersonality, BotPersonalityProfile> = {
  STAR_CHASER: {
    id: 'STAR_CHASER',
    name: 'Star Chaser',
    shortLabel: 'Star Chaser',
    accentColor: '#F59E0B',
    badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    description: 'Aggressively chases marquee stars and high-rated match winners early, while protecting minimum squad reserves.',
    minDelayMs: 550,
    maxDelayMs: 1450,
    baseValueMultiplier: 1.08,
    starBonusThreshold: 600,
    starBonusMultiplier: 1.55,
    bargainBonusMultiplier: 0.9,
    maxSinglePlayerPurseShare: 0.28,
    biddingWarWillingness: 0.85,
  },
  BARGAIN_HUNTER: {
    id: 'BARGAIN_HUNTER',
    name: 'Bargain Hunter',
    shortLabel: 'Bargain',
    accentColor: '#10B981',
    badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    description: 'Targets value-for-money picks, avoids expensive bidding wars, and preserves purse for late-round steals.',
    minDelayMs: 950,
    maxDelayMs: 2150,
    baseValueMultiplier: 0.72,
    starBonusThreshold: 700,
    starBonusMultiplier: 1.05,
    bargainBonusMultiplier: 1.32,
    maxSinglePlayerPurseShare: 0.14,
    biddingWarWillingness: 0.3,
  },
  BALANCED_BUILDER: {
    id: 'BALANCED_BUILDER',
    name: 'Balanced Builder',
    shortLabel: 'Balanced',
    accentColor: '#38BDF8',
    badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    description: 'Spreads spending evenly across batters, bowlers, all-rounders, and wicketkeepers for an optimal Playing XI.',
    minDelayMs: 700,
    maxDelayMs: 1750,
    baseValueMultiplier: 0.95,
    starBonusThreshold: 650,
    starBonusMultiplier: 1.2,
    bargainBonusMultiplier: 1.12,
    maxSinglePlayerPurseShare: 0.19,
    biddingWarWillingness: 0.58,
  },
};

export const BOT_PERSONALITY_LIST: readonly BotPersonality[] = [
  'STAR_CHASER',
  'BARGAIN_HUNTER',
  'BALANCED_BUILDER',
] as const;

/** Ideal role targets for Balanced Builder XI construction */
const BALANCED_ROLE_TARGETS: Record<'BAT' | 'BOWL' | 'AR' | 'WK', number> = {
  BAT: 4,
  BOWL: 4,
  AR: 2,
  WK: 1,
};

export interface AiAuctionConfig {
  bot_count: number;
  starting_purse: number;
  timer_seconds: number;
  bot_mix: AiBotMixMode;
  human_team_name: string;
  human_team_color: string;
  squad_size: number;
  max_overseas: number;
  min_wk: number;
}

export interface AiAuctionTeam {
  id: string;
  name: string;
  short_code: string;
  color: string;
  is_human: boolean;
  personality: BotPersonality | null;
  personality_label: string;
  purse_remaining: number;
  squad: BoughtPlayer[];
  composition: XiSquadComposition;
  has_passed_current: boolean;
  is_connected: boolean;
}

export interface AiAuctionBid {
  id: string;
  player_id: string;
  team_id: string;
  team_name: string;
  team_short_code: string;
  team_color: string;
  is_human: boolean;
  personality: BotPersonality | null;
  amount: number;
  sequence: number;
  reasoning?: string;
  timestamp: number;
}

export interface AiAuctionRankingEntry {
  rank: number;
  team_id: string;
  team_name: string;
  team_short_code: string;
  team_color: string;
  is_human: boolean;
  personality: BotPersonality | null;
  personality_description: string;
  total_score: number;
  rating_breakdown: XiScoreBreakdown;
  amount_spent: number;
  purse_remaining: number;
  squad: BoughtPlayer[];
  comparison_note: string;
}

export interface AiAuctionEventLog {
  id: string;
  text: string;
  type: 'info' | 'bid' | 'sold' | 'unsold' | 'complete';
  timestamp: number;
}

export interface AiAuctionPublicState {
  session_id: string;
  owner_user_id: string | null;
  is_guest: boolean;
  is_saved: boolean;
  saved_at: number | null;
  share_token: string;
  phase: AiAuctionPhase;
  config: AiAuctionConfig;
  teams: AiAuctionTeam[];
  current_player: Player | null;
  current_bid: number;
  current_bidder_id: string | null;
  timer_ends_at: number;
  server_time: number;
  is_paused: boolean;
  pause_remaining_ms: number;
  bids: AiAuctionBid[];
  nominated_count: number;
  sold_count: number;
  unsold_count: number;
  remaining_pool_count: number;
  unsold_requeue_count: number;
  rankings: AiAuctionRankingEntry[];
  pool_dataset: typeof AI_POOL_DATASET;
  recent_events: AiAuctionEventLog[];
  created_at: number;
  updated_at: number;
}

export interface BotValuationResult {
  fairValue: number;
  maxBid: number;
  maxLegalBid: number;
  roleUrgency: number;
  reasoning: string;
}

export interface BotDecisionResult {
  shouldBid: boolean;
  targetAmount: number;
  delayMs: number;
  valuation: BotValuationResult;
  reasoning: string;
}

export function roundDownToBidStep(amount: number, step: number = AI_BID_STEP): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor(amount / step) * step;
}

export function roundUpToBidStep(amount: number, step: number = AI_BID_STEP): number {
  if (!Number.isFinite(amount) || amount <= 0) return step;
  return Math.ceil(amount / step) * step;
}

export function normalizeAiAuctionConfig(overrides?: Partial<AiAuctionConfig>): AiAuctionConfig {
  const botCount = Math.min(
    AI_MAX_BOTS,
    Math.max(AI_MIN_BOTS, Math.round(Number(overrides?.bot_count ?? AI_DEFAULT_BOTS)))
  );
  const purse = Math.min(
    AI_MAX_PURSE,
    Math.max(AI_MIN_PURSE, Math.round(Number(overrides?.starting_purse ?? XI_DEFAULT_PURSE)))
  );
  const timer = Math.min(
    AI_MAX_TIMER_SECONDS,
    Math.max(AI_MIN_TIMER_SECONDS, Math.round(Number(overrides?.timer_seconds ?? AI_DEFAULT_TIMER_SECONDS)))
  );
  const rawMix = overrides?.bot_mix;
  const botMix: AiBotMixMode =
    rawMix === 'STAR_CHASER' || rawMix === 'BARGAIN_HUNTER' || rawMix === 'BALANCED_BUILDER'
      ? rawMix
      : 'MIXED';
  const humanName =
    typeof overrides?.human_team_name === 'string' && overrides.human_team_name.trim().length > 0
      ? overrides.human_team_name.trim().slice(0, 30)
      : 'Your Franchise XI';
  const humanColor =
    typeof overrides?.human_team_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(overrides.human_team_color)
      ? overrides.human_team_color
      : '#D6B65D';

  return {
    bot_count: botCount,
    starting_purse: purse,
    timer_seconds: timer,
    bot_mix: botMix,
    human_team_name: humanName,
    human_team_color: humanColor,
    squad_size: XI_SQUAD_SIZE,
    max_overseas: XI_MAX_OVERSEAS,
    min_wk: XI_MIN_WICKETKEEPERS,
  };
}

export function deriveShortCode(name: string): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0].toUpperCase()).join('').slice(0, 4);
  }
  const clean = (words[0] || 'XI').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.slice(0, 4) || 'XI';
}

export function buildInitialAiTeams(config: AiAuctionConfig): AiAuctionTeam[] {
  const humanTeam: AiAuctionTeam = {
    id: 'human',
    name: config.human_team_name,
    short_code: deriveShortCode(config.human_team_name),
    color: config.human_team_color,
    is_human: true,
    personality: null,
    personality_label: 'Human Manager',
    purse_remaining: config.starting_purse,
    squad: [],
    composition: countSquadComposition([]),
    has_passed_current: false,
    is_connected: true,
  };

  // Use official IPL franchise identities for bots (excluding name clash with human)
  const presets = OFFICIAL_IPL_FRANCHISES.filter(
    (f) => f.name.toLowerCase() !== config.human_team_name.toLowerCase()
  );

  const botTeams: AiAuctionTeam[] = [];
  for (let i = 0; i < config.bot_count; i++) {
    const preset = presets[i % presets.length];
    const personality: BotPersonality =
      config.bot_mix === 'MIXED'
        ? BOT_PERSONALITY_LIST[i % BOT_PERSONALITY_LIST.length]
        : config.bot_mix;
    const profile = BOT_PERSONALITY_PROFILES[personality];
    botTeams.push({
      id: `bot-${i + 1}`,
      name: preset.name,
      short_code: preset.short_code,
      color: preset.color,
      is_human: false,
      personality,
      personality_label: profile.name,
      purse_remaining: config.starting_purse,
      squad: [],
      composition: countSquadComposition([]),
      has_passed_current: false,
      is_connected: true,
    });
  }

  return [humanTeam, ...botTeams];
}

/**
 * Computes a transparent, deterministic market value & maximum bid for a bot
 * on a given player, scaled by purse, squad needs, rating, and personality.
 */
export function computeBotValuation(
  bot: AiAuctionTeam,
  player: Player,
  startingPurse: number,
  poolContext?: XiPoolContext
): BotValuationResult {
  const personality = bot.personality || 'BALANCED_BUILDER';
  const profile = BOT_PERSONALITY_PROFILES[personality];
  const comp = countSquadComposition(bot.squad);
  const maxLegalBid = computeMaxAffordableXiPrice(bot.squad, bot.purse_remaining, player, poolContext);

  if (maxLegalBid < player.base_price) {
    return {
      fairValue: 0,
      maxBid: 0,
      maxLegalBid,
      roleUrgency: 0,
      reasoning: 'Cannot legally afford base price while protecting reserves.',
    };
  }

  const rating = getPlayerRating(player);
  const normalizedRating = Math.min(1, Math.max(0.15, rating / 950));
  const purseScale = startingPurse / XI_DEFAULT_PURSE;

  // Baseline fair market value curve: ~₹25L at low ratings up to ~₹18 Cr at top ratings (at ₹100 Cr purse)
  const curveValue = (25_00_000 + Math.pow(normalizedRating, 2.2) * 17_50_00_000) * purseScale;
  const fairValue = Math.max(player.base_price, roundUpToBidStep(curveValue));

  // Role urgency multiplier
  const roleCode = normalizeRoleToCode(player.role);
  let roleUrgency = 1.0;
  if (isPlayerWicketkeeper(player)) {
    if (comp.wk === 0) {
      roleUrgency = comp.remainingSlots <= 3 ? 1.65 : comp.remainingSlots <= 5 ? 1.3 : 1.12;
    } else if (comp.wk >= 2) {
      roleUrgency = 0.6;
    } else {
      roleUrgency = 0.78;
    }
  } else if (roleCode === 'BAT' || roleCode === 'BOWL' || roleCode === 'AR') {
    const target = BALANCED_ROLE_TARGETS[roleCode];
    const currentCount = roleCode === 'BAT' ? comp.bat : roleCode === 'BOWL' ? comp.bowl : comp.ar;
    if (currentCount < target) {
      const deficit = target - currentCount;
      roleUrgency = personality === 'BALANCED_BUILDER' ? 1.08 + deficit * 0.1 : 1.0 + deficit * 0.05;
    } else if (currentCount >= target + 1) {
      roleUrgency = personality === 'BALANCED_BUILDER' ? 0.68 : 0.85;
    }
  }

  // Overseas slight adjustment
  if (isPlayerOverseas(player) && comp.remainingOverseasSlots === 1) {
    // Save final overseas slot for stronger players
    roleUrgency *= rating >= 550 ? 1.1 : 0.75;
  }

  // Personality multiplier
  let personalityMult = profile.baseValueMultiplier;
  let tag = profile.shortLabel;

  if (personality === 'STAR_CHASER') {
    if (rating >= profile.starBonusThreshold || player.tier === 'A') {
      personalityMult *= profile.starBonusMultiplier;
      tag = 'marquee target';
    } else if (rating < 350 && player.tier === 'C') {
      personalityMult *= 0.72;
      tag = 'low priority';
    }
  } else if (personality === 'BARGAIN_HUNTER') {
    const isUndervalued = player.base_price <= 50_00_000 && rating >= 380;
    if (isUndervalued) {
      personalityMult *= profile.bargainBonusMultiplier;
      tag = 'value steal';
    } else if (rating >= profile.starBonusThreshold) {
      personalityMult *= profile.starBonusMultiplier;
      tag = 'cautious star cap';
    }
  } else {
    // Balanced Builder rewards affordable solid ratings & role gaps
    if (rating >= profile.starBonusThreshold) {
      personalityMult *= profile.starBonusMultiplier;
      tag = 'core pillar';
    } else if (player.base_price <= 50_00_000 && rating >= 320) {
      personalityMult *= profile.bargainBonusMultiplier;
      tag = 'balanced depth';
    }
  }

  // Purse pacing factor: adjust ceiling smoothly to remaining budget vs remaining slots
  const avgPursePerSlot = bot.purse_remaining / Math.max(1, comp.remainingSlots);
  const shareCap =
    comp.needsWicketkeeper && isPlayerWicketkeeper(player) && comp.remainingSlots <= 2
      ? maxLegalBid
      : Math.max(
          player.base_price,
          Math.min(bot.purse_remaining * profile.maxSinglePlayerPurseShare, avgPursePerSlot * (1.7 + profile.biddingWarWillingness * 1.1))
        );

  const rawMax = Math.min(fairValue * personalityMult * roleUrgency, shareCap, maxLegalBid);
  const maxBid = Math.max(
    player.base_price <= rawMax ? player.base_price : 0,
    Math.min(maxLegalBid, roundDownToBidStep(rawMax))
  );

  // Edge case: if bot desperately needs its ONLY WK in final 2 slots, allow bidding up to maxLegalBid
  const finalMaxBid =
    isPlayerWicketkeeper(player) && comp.needsWicketkeeper && comp.remainingSlots <= 2
      ? Math.max(maxBid, Math.min(maxLegalBid, Math.max(player.base_price, roundDownToBidStep(avgPursePerSlot * 1.4))))
      : maxBid;

  return {
    fairValue,
    maxBid: finalMaxBid,
    maxLegalBid,
    roleUrgency: Number(roleUrgency.toFixed(2)),
    reasoning: `${profile.name} (${tag}): val ${formatCurrency(fairValue)}, cap ${formatCurrency(finalMaxBid)}`,
  };
}

/**
 * Pure, testable bot decision function. Never places an illegal bid.
 */
export function decideBotBidAction(params: {
  bot: AiAuctionTeam;
  player: Player;
  currentBid: number;
  currentBidderId: string | null;
  startingPurse: number;
  poolContext?: XiPoolContext;
  /** Uniform random value in [0, 1) for controlled variance */
  rng?: () => number;
  /** Optional custom delay bounds */
  delayScale?: number;
}): BotDecisionResult {
  const {
    bot,
    player,
    currentBid,
    currentBidderId,
    startingPurse,
    poolContext,
    rng = Math.random,
    delayScale = 1,
  } = params;

  const personality = bot.personality || 'BALANCED_BUILDER';
  const profile = BOT_PERSONALITY_PROFILES[personality];
  const valuation = computeBotValuation(bot, player, startingPurse, poolContext);

  const computeDelay = () => {
    const raw = profile.minDelayMs + rng() * (profile.maxDelayMs - profile.minDelayMs);
    return Math.max(50, Math.round(raw * delayScale));
  };

  if (bot.is_human || bot.has_passed_current || currentBidderId === bot.id) {
    return {
      shouldBid: false,
      targetAmount: 0,
      delayMs: 0,
      valuation,
      reasoning: 'Not eligible to raise right now.',
    };
  }

  // Choose next bid increment based on personality aggressiveness
  const hasBid = Boolean(currentBidderId && currentBid > 0);
  let targetAmount: number;
  if (!hasBid) {
    targetAmount = player.base_price;
  } else {
    const r = rng();
    const bump =
      personality === 'STAR_CHASER' && valuation.maxBid - currentBid >= 2_00_00_000 && r > 0.6
        ? 50_00_000
        : AI_BID_STEP;
    targetAmount = currentBid + bump;
  }

  // Strictly verify hard XI squad + reserve rules
  const legalCheck = validateXiPlayerAddition(
    bot.squad,
    bot.purse_remaining,
    player,
    targetAmount,
    poolContext
  );
  if (!legalCheck.valid) {
    // If bump was ₹50L and failed, retry with ₹25L
    if (hasBid && targetAmount > currentBid + AI_BID_STEP) {
      const fallback = currentBid + AI_BID_STEP;
      const fallbackCheck = validateXiPlayerAddition(
        bot.squad,
        bot.purse_remaining,
        player,
        fallback,
        poolContext
      );
      if (!fallbackCheck.valid) {
        return {
          shouldBid: false,
          targetAmount: 0,
          delayMs: 0,
          valuation,
          reasoning: fallbackCheck.reason || 'Rule constraint prevents bidding.',
        };
      }
      targetAmount = fallback;
    } else {
      return {
        shouldBid: false,
        targetAmount: 0,
        delayMs: 0,
        valuation,
        reasoning: legalCheck.reason || 'Rule constraint prevents bidding.',
      };
    }
  }

  // Must stay at or below bot's calculated valuation cap
  if (targetAmount > valuation.maxBid) {
    return {
      shouldBid: false,
      targetAmount: 0,
      delayMs: 0,
      valuation,
      reasoning: `Exceeded ${profile.name} max price (${formatCurrency(valuation.maxBid)}).`,
    };
  }

  // Controlled randomness so bots aren't 100% robotic near their ceiling
  const headroomRatio = (valuation.maxBid - targetAmount) / Math.max(1, valuation.maxBid);
  const comp = countSquadComposition(bot.squad);
  const isMandatoryWkDesperation =
    isPlayerWicketkeeper(player) && comp.needsWicketkeeper && comp.remainingSlots <= 2;

  if (!isMandatoryWkDesperation && hasBid && headroomRatio < 0.12) {
    const stayInChance = 0.35 + profile.biddingWarWillingness * 0.5;
    if (rng() > stayInChance) {
      return {
        shouldBid: false,
        targetAmount: 0,
        delayMs: 0,
        valuation,
        reasoning: `${profile.name} bowed out near valuation limit.`,
      };
    }
  }

  return {
    shouldBid: true,
    targetAmount,
    delayMs: computeDelay(),
    valuation,
    reasoning: valuation.reasoning,
  };
}

/**
 * Generates final rankings and understandable comparisons reusing the existing
 * 5-pillar scoring engine (`scoreCompletedXi`).
 */
export function computeAiAuctionRankings(
  teams: readonly AiAuctionTeam[],
  startingPurse: number
): AiAuctionRankingEntry[] {
  const scored = teams
    .map((team) => {
      const breakdown = scoreCompletedXi(team.squad, team.purse_remaining, startingPurse);
      const amountSpent = Math.max(0, startingPurse - team.purse_remaining);
      return {
        team,
        breakdown,
        amountSpent,
      };
    })
    .sort((a, b) => {
      if (b.breakdown.total_score !== a.breakdown.total_score) {
        return b.breakdown.total_score - a.breakdown.total_score;
      }
      if (b.breakdown.squad_balance_score !== a.breakdown.squad_balance_score) {
        return b.breakdown.squad_balance_score - a.breakdown.squad_balance_score;
      }
      return b.team.purse_remaining - a.team.purse_remaining;
    });

  const leader = scored[0];

  return scored.map((item, idx) => {
    const rank = idx + 1;
    let comparisonNote = '';
    if (idx === 0) {
      comparisonNote = 'Highest overall 5-pillar team rating with strong balance across departments.';
    } else if (leader) {
      const diffs: Array<{ label: string; gap: number }> = [
        {
          label: 'individual ratings',
          gap: Number((leader.breakdown.individual_performance_score - item.breakdown.individual_performance_score).toFixed(1)),
        },
        {
          label: 'batting strength',
          gap: Number((leader.breakdown.batting_strength_score - item.breakdown.batting_strength_score).toFixed(1)),
        },
        {
          label: 'bowling strength',
          gap: Number((leader.breakdown.bowling_strength_score - item.breakdown.bowling_strength_score).toFixed(1)),
        },
        {
          label: 'all-rounder impact',
          gap: Number((leader.breakdown.allrounder_strength_score - item.breakdown.allrounder_strength_score).toFixed(1)),
        },
        {
          label: 'squad balance',
          gap: Number((leader.breakdown.squad_balance_score - item.breakdown.squad_balance_score).toFixed(1)),
        },
      ].sort((x, y) => y.gap - x.gap);

      const totalGap = leader.breakdown.total_score - item.breakdown.total_score;
      const topReason = diffs[0];
      if (totalGap === 0) {
        comparisonNote = `Tied on rating with ${leader.team.name}; ranked behind on balance/purse tiebreaker.`;
      } else if (topReason && topReason.gap > 0) {
        comparisonNote = `${totalGap} pts behind ${leader.team.name}, mainly in ${topReason.label} (-${topReason.gap}).`;
      } else {
        comparisonNote = `${totalGap} pts behind ${leader.team.name} overall.`;
      }
    }

    const personalityDesc = item.team.personality
      ? BOT_PERSONALITY_PROFILES[item.team.personality].description
      : 'Managed directly by you.';

    return {
      rank,
      team_id: item.team.id,
      team_name: item.team.name,
      team_short_code: item.team.short_code,
      team_color: item.team.color,
      is_human: item.team.is_human,
      personality: item.team.personality,
      personality_description: personalityDesc,
      total_score: item.breakdown.total_score,
      rating_breakdown: item.breakdown,
      amount_spent: item.amountSpent,
      purse_remaining: item.team.purse_remaining,
      squad: [...item.team.squad],
      comparison_note: comparisonNote,
    };
  });
}

export function validateAiHumanBid(params: {
  human: AiAuctionTeam;
  phase: AiAuctionPhase;
  isPaused: boolean;
  timerEndsAt: number;
  currentPlayer: Player | null;
  currentBid: number;
  currentBidderId: string | null;
  requestedValue: number;
  isExplicitAmount?: boolean;
  poolContext?: XiPoolContext;
  now?: number;
}): { valid: boolean; reason?: string; targetAmount?: number } {
  const {
    human,
    phase,
    isPaused,
    timerEndsAt,
    currentPlayer,
    currentBid,
    currentBidderId,
    requestedValue,
    isExplicitAmount = false,
    poolContext,
    now = Date.now(),
  } = params;

  if (isPaused || phase === 'paused') {
    return { valid: false, reason: 'Auction is paused.' };
  }
  if (phase !== 'bidding') {
    return { valid: false, reason: 'Bidding is not currently active.' };
  }
  if (!currentPlayer) {
    return { valid: false, reason: 'No active player on the block.' };
  }
  if (timerEndsAt > 0 && now >= timerEndsAt) {
    return { valid: false, reason: 'Bidding timer has expired.' };
  }
  if (currentBidderId === human.id) {
    return { valid: false, reason: 'You are already the highest bidder.' };
  }
  if (human.has_passed_current) {
    return { valid: false, reason: 'You passed on this player.' };
  }

  let targetAmount: number;
  if (isExplicitAmount) {
    targetAmount = Math.round(requestedValue);
  } else if (!currentBidderId || currentBid === 0) {
    targetAmount = currentPlayer.base_price;
  } else {
    targetAmount = currentBid + Math.round(requestedValue);
  }

  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    return { valid: false, reason: 'Invalid bid amount.' };
  }

  if (!currentBidderId || currentBid === 0) {
    if (targetAmount < currentPlayer.base_price) {
      return {
        valid: false,
        reason: `Opening bid must be at least ${formatCurrency(currentPlayer.base_price)}.`,
      };
    }
  } else if (targetAmount <= currentBid) {
    return {
      valid: false,
      reason: `Bid must exceed current bid of ${formatCurrency(currentBid)}.`,
    };
  }

  const check = validateXiPlayerAddition(
    human.squad,
    human.purse_remaining,
    currentPlayer,
    targetAmount,
    poolContext
  );
  if (!check.valid) {
    return { valid: false, reason: check.reason || 'Bid violates squad rules.' };
  }

  return { valid: true, targetAmount };
}
