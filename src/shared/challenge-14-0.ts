/**
 * 14-0 Auction Challenge — Shared Domain Logic
 * --------------------------------------------
 * Multiplayer IPL-only auction challenge (2–10 participants):
 *   - Equal starting purse (default ₹100 Cr, configurable by host)
 *   - Strictly 11 players per squad (max 4 overseas, min 1 WK, reserve protected)
 *   - Canonical 274-player IPL dataset (`ALL_PLAYERS` from `player-data.ts`)
 *   - Server-authoritative random nomination without repeats
 *   - Seeded, reproducible 14-match tournament simulation using existing
 *     5-pillar team scoring engine as the foundation
 *   - Ranking order: 1) Wins DESC, 2) Team Score DESC, 3) Remaining Purse DESC
 */

import { BoughtPlayer, Player } from './types';
import { BID_INCREMENTS, formatCurrency } from './constants';
import {
  XI_DEFAULT_PURSE,
  XI_MAX_OVERSEAS,
  XI_MIN_WICKETKEEPERS,
  XI_SQUAD_SIZE,
  XiPoolContext,
  XiScoreBreakdown,
  XiSquadComposition,
  countSquadComposition,
  scoreCompletedXi,
  validateXiPlayerAddition,
} from './ipl-xi-rules';

export const C14_MIN_PARTICIPANTS = 2;
export const C14_MAX_PARTICIPANTS = 10;
export const C14_MATCHES_PER_TEAM = 14;
export const C14_MAX_UNSOLD_CYCLES = 2;
export const C14_MIN_PURSE = 50_00_00_000; // ₹50 Cr
export const C14_MAX_PURSE = 150_00_00_000; // ₹150 Cr
export const C14_DEFAULT_TIMER_SECONDS = 15;
export const C14_MIN_TIMER_SECONDS = 8;
export const C14_MAX_TIMER_SECONDS = 30;
export const C14_PURSE_PRESETS = [
  { label: '₹80 Cr', value: 80_00_00_000 },
  { label: '₹100 Cr', value: 100_00_00_000 },
  { label: '₹120 Cr', value: 120_00_00_000 },
  { label: '₹150 Cr', value: 150_00_00_000 },
] as const;

export type Challenge140Phase =
  | 'lobby'
  | 'bidding'
  | 'sold'
  | 'unsold'
  | 'paused'
  | 'simulating'
  | 'completed';

export interface Challenge140Config {
  max_participants: number;
  starting_purse: number;
  timer_seconds: number;
  squad_size: number;
  max_overseas: number;
  min_wk: number;
  matches_per_team: number;
  room_name: string;
}

export interface Challenge140Participant {
  user_id: string;
  display_name: string;
  team_name: string;
  team_short_code: string;
  team_color: string;
  is_host: boolean;
  is_ready: boolean;
  is_connected: boolean;
  disconnected_at: number | null;
  purse_remaining: number;
  squad: BoughtPlayer[];
  composition: XiSquadComposition;
  has_passed_current: boolean;
}

export interface Challenge140Bid {
  id: string;
  player_id: string;
  user_id: string;
  team_name: string;
  team_short_code: string;
  team_color: string;
  amount: number;
  sequence: number;
  timestamp: number;
}

export interface Challenge140Fixture {
  match_number: number;
  round: number;
  team_a_user_id: string;
  team_a_name: string;
  team_a_code: string;
  team_a_color: string;
  team_b_user_id: string;
  team_b_name: string;
  team_b_code: string;
  team_b_color: string;
  team_a_rating: number;
  team_b_rating: number;
  team_a_win_prob: number;
  winner_user_id: string;
  loser_user_id: string;
  margin_summary: string;
}

export interface Challenge140LeaderboardEntry {
  rank: number;
  user_id: string;
  display_name: string;
  team_name: string;
  team_short_code: string;
  team_color: string;
  matches_played: number;
  wins: number;
  losses: number;
  team_score: number;
  rating_breakdown: XiScoreBreakdown;
  purse_remaining: number;
  amount_spent: number;
  squad: BoughtPlayer[];
}

export interface Challenge140SharePayload {
  room_code: string;
  room_name: string;
  mode: '14-0 Auction Challenge';
  simulation_seed: string;
  completed_at: number;
  winner: {
    user_id: string;
    team_name: string;
    team_short_code: string;
    team_color: string;
    display_name: string;
    wins: number;
    losses: number;
    team_score: number;
    purse_remaining: number;
  };
  standings: Challenge140LeaderboardEntry[];
}

export interface Challenge140PublicState {
  room_code: string;
  host_user_id: string;
  phase: Challenge140Phase;
  config: Challenge140Config;
  participants: Challenge140Participant[];
  current_player: Player | null;
  current_bid: number;
  current_bidder_id: string | null;
  timer_ends_at: number;
  server_time: number;
  is_paused: boolean;
  pause_remaining_ms: number;
  bids: Challenge140Bid[];
  nominated_count: number;
  sold_count: number;
  unsold_count: number;
  remaining_pool_count: number;
  unsold_requeue_count: number;
  simulation_seed: string | null;
  fixtures: Challenge140Fixture[];
  leaderboard: Challenge140LeaderboardEntry[];
  share_token: string;
  share_payload: Challenge140SharePayload | null;
  pool_dataset: 'IPL_2026_MEGA_CANONICAL_274';
  recent_events: Array<{ id: string; text: string; type: 'info' | 'bid' | 'sold' | 'unsold' | 'complete'; timestamp: number }>;
  created_at: number;
  updated_at: number;
}

export const C14_BID_INCREMENTS = BID_INCREMENTS;

export function generateChallengeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Deterministic seeded PRNG (FNV-1a string hash + mulberry32).
 * Makes 14-match tournament outcomes strictly reproducible from the stored seed.
 */
export function createSeededRng(seed: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Builds standard circle-method round-robin rounds for an EVEN number of teams.
 * Returns (N - 1) rounds, each containing N/2 disjoint pairings.
 */
function buildEvenRoundRobinRounds(teamIds: readonly string[]): Array<Array<[string, string]>> {
  const n = teamIds.length;
  const fixed = teamIds[0];
  const rotating = teamIds.slice(1);
  const rounds: Array<Array<[string, string]>> = [];

  for (let r = 0; r < n - 1; r++) {
    const round: Array<[string, string]> = [];
    const rotated = [fixed, ...rotating];
    for (let i = 0; i < n / 2; i++) {
      round.push([rotated[i], rotated[n - 1 - i]]);
    }
    rounds.push(round);
    // Rotate clockwise
    rotating.unshift(rotating.pop()!);
  }
  return rounds;
}

/**
 * Generates a balanced 14-match-per-team fixture schedule for ANY participant
 * count `N` in `[2, 10]`.
 *
 * Guarantees:
 *   - Every participant plays EXACTLY 14 matches.
 *   - Total fixtures = `(N * 14) / 2` (always an exact integer).
 *   - Zero self-matches.
 *   - Repeat opponents distributed as evenly as mathematically possible.
 *   - Deterministic given `seed`.
 */
export function generate14MatchFixtures(
  participantIds: readonly string[],
  seed: string = 'c14-default-seed'
): Array<{ round: number; match_number: number; team_a_id: string; team_b_id: string }> {
  const n = participantIds.length;
  if (n < C14_MIN_PARTICIPANTS || n > C14_MAX_PARTICIPANTS) {
    throw new Error(
      `14-0 Challenge requires between ${C14_MIN_PARTICIPANTS} and ${C14_MAX_PARTICIPANTS} participants (got ${n}).`
    );
  }
  const uniqueIds = Array.from(new Set(participantIds));
  if (uniqueIds.length !== n) {
    throw new Error('Duplicate participant IDs passed to fixture generator.');
  }

  const rng = createSeededRng(`${seed}:fixtures`);
  const ordered = seededShuffle(uniqueIds, rng);
  const rawMatches: Array<[string, string]> = [];

  if (n % 2 === 0) {
    // Even N: (N-1) rounds where every team plays 1 match/round.
    const fullCycles = Math.floor(C14_MATCHES_PER_TEAM / (n - 1));
    const remainderRounds = C14_MATCHES_PER_TEAM % (n - 1);

    for (let c = 0; c < fullCycles; c++) {
      const rounds = buildEvenRoundRobinRounds(ordered);
      for (const round of rounds) {
        for (const pair of round) {
          rawMatches.push(c % 2 === 0 ? pair : [pair[1], pair[0]]);
        }
      }
    }

    if (remainderRounds > 0) {
      const rounds = seededShuffle(buildEvenRoundRobinRounds(ordered), rng);
      for (let r = 0; r < remainderRounds; r++) {
        for (const pair of rounds[r]) {
          rawMatches.push(rng() < 0.5 ? pair : [pair[1], pair[0]]);
        }
      }
    }
  } else {
    // Odd N: every complete round-robin gives each team exactly (N - 1) matches.
    // Remaining degree d = 14 - fullCycles * (N - 1) is ALWAYS even for odd N,
    // so it decomposes cleanly into (d / 2) Hamiltonian cycles (each adds 2 games/team).
    const fullCycles = Math.floor(C14_MATCHES_PER_TEAM / (n - 1));
    const remainingDegree = C14_MATCHES_PER_TEAM - fullCycles * (n - 1);

    for (let c = 0; c < fullCycles; c++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          rawMatches.push((i + j + c) % 2 === 0 ? [ordered[i], ordered[j]] : [ordered[j], ordered[i]]);
        }
      }
    }

    const cycleCount = remainingDegree / 2;
    const maxStep = Math.floor((n - 1) / 2);
    const steps = seededShuffle(
      Array.from({ length: maxStep }, (_, idx) => idx + 1),
      rng
    );

    for (let k = 0; k < cycleCount; k++) {
      const step = steps[k % steps.length];
      for (let i = 0; i < n; i++) {
        const j = (i + step) % n;
        rawMatches.push([ordered[i], ordered[j]]);
      }
    }
  }

  const shuffled = seededShuffle(rawMatches, rng);
  return shuffled.map(([a, b], idx) => ({
    round: Math.floor(idx / Math.max(1, Math.floor(n / 2))) + 1,
    match_number: idx + 1,
    team_a_id: a,
    team_b_id: b,
  }));
}

/**
 * Computes a logistic win probability for team A against team B based on effective
 * 5-pillar team ratings. Higher ratings have higher win odds, while controlled
 * randomness allows occasional upsets.
 */
export function computeMatchWinProbability(ratingA: number, ratingB: number): number {
  const diff = ratingA - ratingB;
  const prob = 1 / (1 + Math.exp(-diff / 10));
  // Clamp slightly so no team is ever mathematically 0% or 100%
  return Math.min(0.95, Math.max(0.05, Number(prob.toFixed(4))));
}

function buildMarginSummary(winnerScore: number, loserScore: number, rng: () => number): string {
  const edge = Math.max(0, winnerScore - loserScore);
  if (rng() < 0.5) {
    const runs = Math.max(3, Math.min(55, Math.round(6 + edge * 1.4 + rng() * 18)));
    return `Won by ${runs} runs`;
  }
  const wickets = Math.max(1, Math.min(8, Math.round(2 + (edge / 18) * 3 + rng() * 3)));
  const ballsLeft = Math.max(1, Math.min(24, Math.round(2 + rng() * 16)));
  return `Won by ${wickets} wkt${wickets === 1 ? '' : 's'} (${ballsLeft}b left)`;
}

/**
 * Runs the complete server-authoritative 14-match tournament simulation using
 * the stored server-generated `seed`. Returns fixtures, sorted leaderboard,
 * and share payload.
 */
export function simulate14MatchTournament(params: {
  room_code: string;
  room_name: string;
  participants: readonly Challenge140Participant[];
  starting_purse: number;
  seed: string;
  completed_at?: number;
}): {
  fixtures: Challenge140Fixture[];
  leaderboard: Challenge140LeaderboardEntry[];
  share_payload: Challenge140SharePayload;
} {
  const { room_code, room_name, participants, starting_purse, seed, completed_at = Date.now() } = params;
  const rng = createSeededRng(`${seed}:matches`);

  const scoreByUser = new Map<string, XiScoreBreakdown>();
  const statsByUser = new Map<string, { wins: number; losses: number; matches: number }>();
  const participantByUser = new Map<string, Challenge140Participant>();

  for (const p of participants) {
    const breakdown = scoreCompletedXi(p.squad, p.purse_remaining, starting_purse);
    scoreByUser.set(p.user_id, breakdown);
    statsByUser.set(p.user_id, { wins: 0, losses: 0, matches: 0 });
    participantByUser.set(p.user_id, p);
  }

  const rawFixtures = generate14MatchFixtures(
    participants.map((p) => p.user_id),
    seed
  );

  const fixtures: Challenge140Fixture[] = rawFixtures.map((f) => {
    const teamA = participantByUser.get(f.team_a_id)!;
    const teamB = participantByUser.get(f.team_b_id)!;
    const scoreA = scoreByUser.get(f.team_a_id)!;
    const scoreB = scoreByUser.get(f.team_b_id)!;

    // Effective match rating blends overall 5-pillar score with batting/bowling/AR/balance
    const ratingA = Number(
      (
        scoreA.total_score * 0.65 +
        (scoreA.batting_strength_score + scoreA.bowling_strength_score) * 0.55 +
        scoreA.allrounder_strength_score * 0.8 +
        scoreA.squad_balance_score * 0.5
      ).toFixed(2)
    );
    const ratingB = Number(
      (
        scoreB.total_score * 0.65 +
        (scoreB.batting_strength_score + scoreB.bowling_strength_score) * 0.55 +
        scoreB.allrounder_strength_score * 0.8 +
        scoreB.squad_balance_score * 0.5
      ).toFixed(2)
    );

    const winProbA = computeMatchWinProbability(ratingA, ratingB);
    const aWins = rng() < winProbA;
    const winner = aWins ? teamA : teamB;
    const loser = aWins ? teamB : teamA;
    const winScore = aWins ? ratingA : ratingB;
    const loseScore = aWins ? ratingB : ratingA;

    const stA = statsByUser.get(teamA.user_id)!;
    const stB = statsByUser.get(teamB.user_id)!;
    stA.matches++;
    stB.matches++;
    if (aWins) {
      stA.wins++;
      stB.losses++;
    } else {
      stB.wins++;
      stA.losses++;
    }

    return {
      match_number: f.match_number,
      round: f.round,
      team_a_user_id: teamA.user_id,
      team_a_name: teamA.team_name,
      team_a_code: teamA.team_short_code,
      team_a_color: teamA.team_color,
      team_b_user_id: teamB.user_id,
      team_b_name: teamB.team_name,
      team_b_code: teamB.team_short_code,
      team_b_color: teamB.team_color,
      team_a_rating: ratingA,
      team_b_rating: ratingB,
      team_a_win_prob: winProbA,
      winner_user_id: winner.user_id,
      loser_user_id: loser.user_id,
      margin_summary: buildMarginSummary(winScore, loseScore, rng),
    };
  });

  // Ranking order: 1) Wins DESC, 2) Team Score DESC, 3) Remaining Purse DESC
  const leaderboard: Challenge140LeaderboardEntry[] = participants
    .map((p) => {
      const st = statsByUser.get(p.user_id)!;
      const breakdown = scoreByUser.get(p.user_id)!;
      const amountSpent = Math.max(0, starting_purse - p.purse_remaining);
      return {
        rank: 0,
        user_id: p.user_id,
        display_name: p.display_name,
        team_name: p.team_name,
        team_short_code: p.team_short_code,
        team_color: p.team_color,
        matches_played: st.matches,
        wins: st.wins,
        losses: st.losses,
        team_score: breakdown.total_score,
        rating_breakdown: breakdown,
        purse_remaining: p.purse_remaining,
        amount_spent: amountSpent,
        squad: [...p.squad],
      };
    })
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.team_score !== a.team_score) return b.team_score - a.team_score;
      if (b.purse_remaining !== a.purse_remaining) return b.purse_remaining - a.purse_remaining;
      return a.team_name.localeCompare(b.team_name);
    })
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  const winner = leaderboard[0];
  const share_payload: Challenge140SharePayload = {
    room_code,
    room_name,
    mode: '14-0 Auction Challenge',
    simulation_seed: seed,
    completed_at,
    winner: {
      user_id: winner.user_id,
      team_name: winner.team_name,
      team_short_code: winner.team_short_code,
      team_color: winner.team_color,
      display_name: winner.display_name,
      wins: winner.wins,
      losses: winner.losses,
      team_score: winner.team_score,
      purse_remaining: winner.purse_remaining,
    },
    standings: leaderboard,
  };

  return { fixtures, leaderboard, share_payload };
}

export interface Challenge140BidValidationResult {
  valid: boolean;
  reason?: string;
  targetAmount?: number;
}

/**
 * Authoritative server-side bid validator for 14-0 Auction Challenge.
 */
export function validateChallenge140Bid(params: {
  participant: Challenge140Participant;
  phase: Challenge140Phase;
  isPaused: boolean;
  timerEndsAt: number;
  currentPlayer: Player | null;
  currentBid: number;
  currentBidderId: string | null;
  requestedValue: number;
  isExplicitAmount?: boolean;
  poolContext?: XiPoolContext;
  now?: number;
}): Challenge140BidValidationResult {
  const {
    participant,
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
    return { valid: false, reason: 'Auction is paused by the host.' };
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
  if (currentBidderId === participant.user_id) {
    return { valid: false, reason: 'You are already the highest bidder.' };
  }
  if (participant.has_passed_current) {
    return { valid: false, reason: 'You have passed on this player.' };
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

  const xiCheck = validateXiPlayerAddition(
    participant.squad,
    participant.purse_remaining,
    currentPlayer,
    targetAmount,
    poolContext
  );
  if (!xiCheck.valid) {
    return { valid: false, reason: xiCheck.reason || 'Bid violates squad rules.' };
  }

  return { valid: true, targetAmount };
}

export function createDefaultChallenge140Config(overrides?: Partial<Challenge140Config>): Challenge140Config {
  const rawMaxP = typeof overrides?.max_participants === 'number' && Number.isFinite(overrides.max_participants)
    ? overrides.max_participants
    : 10;
  const maxP = Math.min(
    C14_MAX_PARTICIPANTS,
    Math.max(C14_MIN_PARTICIPANTS, Math.round(rawMaxP))
  );
  const rawPurse = typeof overrides?.starting_purse === 'number' && Number.isFinite(overrides.starting_purse)
    ? overrides.starting_purse
    : XI_DEFAULT_PURSE;
  const purse = Math.min(
    C14_MAX_PURSE,
    Math.max(C14_MIN_PURSE, Math.round(rawPurse))
  );
  const rawTimer = typeof overrides?.timer_seconds === 'number' && Number.isFinite(overrides.timer_seconds)
    ? overrides.timer_seconds
    : C14_DEFAULT_TIMER_SECONDS;
  const timer = Math.min(
    C14_MAX_TIMER_SECONDS,
    Math.max(C14_MIN_TIMER_SECONDS, Math.round(rawTimer))
  );
  const name =
    typeof overrides?.room_name === 'string' && overrides.room_name.trim().length > 0
      ? overrides.room_name.trim().slice(0, 60)
      : '14-0 Auction Challenge';

  return {
    max_participants: maxP,
    starting_purse: purse,
    timer_seconds: timer,
    squad_size: XI_SQUAD_SIZE,
    max_overseas: XI_MAX_OVERSEAS,
    min_wk: XI_MIN_WICKETKEEPERS,
    matches_per_team: C14_MATCHES_PER_TEAM,
    room_name: name,
  };
}

export function refreshParticipantComposition(p: Challenge140Participant): Challenge140Participant {
  return {
    ...p,
    composition: countSquadComposition(p.squad),
  };
}
