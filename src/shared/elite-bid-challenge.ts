/**
 * Elite Bid Challenge — Domain Rules, Privacy Sanitization & Validation
 * ---------------------------------------------------------------------
 * Strictly isolated to IPL Mega Auction (`auction_format === 'IPL_MEGA'`).
 * Never activates in IPL 2027 Mini Auction or PKL Auction.
 */
import {
  formatCurrency,
  getMinReservePerSlot,
  resolveAuctionFormat,
} from './constants';
import type {
  EliteBidChallengePublicState,
  EliteBidChallengeResultRow,
  EliteBidChallengeServerState,
  EliteBidSubmissionRecord,
  Participant,
  RoomSettings,
} from './types';

/** Strictly greater than ₹18 Cr triggers the sealed-bid Elite Bid Challenge. */
export const ELITE_CHALLENGE_THRESHOLD = 18_00_00_000; // ₹18.00 Cr

/** Default sealed-bid window durations (configurable via env for testing/ops). */
export const ELITE_CHALLENGE_DEFAULT_DURATION_MS =
  Number(process.env.ELITE_CHALLENGE_DURATION_MS) > 0
    ? Number(process.env.ELITE_CHALLENGE_DURATION_MS)
    : 30_000;

export const ELITE_CHALLENGE_TIE_BREAKER_DURATION_MS =
  Number(process.env.ELITE_CHALLENGE_TIE_BREAKER_DURATION_MS) > 0
    ? Number(process.env.ELITE_CHALLENGE_TIE_BREAKER_DURATION_MS)
    : 15_000;

/** Safe loop breaker: never loop infinitely on repeated identical ties. */
export const ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS = 3;

/** Precision unit matching existing IPL Mega Auction increment step (₹25 Lakhs). */
export const ELITE_CHALLENGE_BID_STEP = 25_00_000;

/** Maximum overseas players allowed in an IPL Mega Auction squad. */
export const ELITE_CHALLENGE_MAX_OVERSEAS = 8;

export function isEliteBidChallengeEligible(settings?: RoomSettings | null): boolean {
  if (!settings) return false;
  if (settings.sport_type === 'PKL') return false;
  const format = resolveAuctionFormat(settings.sport_type, settings.auction_format);
  return format === 'IPL_MEGA';
}

export function shouldTriggerEliteBidChallenge(params: {
  settings: RoomSettings;
  liveBidAmount: number;
  playerId: string | null | undefined;
  triggeredPlayerIds: Set<string>;
  hasActiveChallenge: boolean;
}): boolean {
  const { settings, liveBidAmount, playerId, triggeredPlayerIds, hasActiveChallenge } = params;
  if (!isEliteBidChallengeEligible(settings)) return false;
  if (!playerId) return false;
  if (hasActiveChallenge) return false;
  if (triggeredPlayerIds.has(playerId)) return false;
  if (!Number.isFinite(liveBidAmount)) return false;
  // Strictly GREATER than ₹18 Cr (₹18.00 Cr itself keeps normal bidding!)
  return liveBidAmount > ELITE_CHALLENGE_THRESHOLD;
}

export function isOverseasPlayer(player?: { is_overseas?: boolean; country?: string; nationality?: string } | null): boolean {
  if (!player) return false;
  if (typeof player.is_overseas === 'boolean') return player.is_overseas;
  const country = (player.country || player.nationality || '').trim().toLowerCase();
  if (!country) return false;
  return country !== 'india';
}

/**
 * Computes the maximum valid final offer a franchise can afford while respecting
 * both remaining purse and existing IPL reserve rule for remaining squad slots.
 */
export function computeMaxAffordableOffer(
  participant: Participant | null | undefined,
  settings: RoomSettings
): number {
  if (!participant) return 0;
  const squadCount = participant.squad?.length ?? 0;
  if (squadCount >= settings.squad_size) return 0;
  const remainingSlotsAfter = Math.max(0, settings.squad_size - (squadCount + 1));
  const minReserve = remainingSlotsAfter * getMinReservePerSlot(settings.sport_type);
  const maxRaw = Math.max(0, participant.purse_remaining - minReserve);
  // Align down to ₹25 L bid precision step
  return Math.floor(maxRaw / ELITE_CHALLENGE_BID_STEP) * ELITE_CHALLENGE_BID_STEP;
}

export interface EliteOfferValidationResult {
  valid: boolean;
  reason?: string;
  normalizedAmount?: number;
}

export function validateEliteOfferSubmission(params: {
  challenge: EliteBidChallengeServerState;
  participant: Participant;
  settings: RoomSettings;
  rawAmount: unknown;
  now?: number;
  allowEdit?: boolean;
}): EliteOfferValidationResult {
  const { challenge, participant, settings, rawAmount, now = Date.now(), allowEdit = true } = params;

  if (!isEliteBidChallengeEligible(settings)) {
    return { valid: false, reason: 'Elite Bid Challenge is only enabled for IPL Mega Auction.' };
  }

  if (challenge.status !== 'OPEN' && challenge.status !== 'TIE_BREAKER') {
    return { valid: false, reason: 'Elite Bid Challenge is no longer accepting submissions.' };
  }

  if (now > challenge.deadline_at) {
    return { valid: false, reason: 'Submission deadline has expired.' };
  }

  if (participant.is_spectator || participant.role === 'spectator') {
    return { valid: false, reason: 'Spectators cannot submit an Elite Bid offer.' };
  }

  if (
    participant.has_exited ||
    participant.participation_status === 'EXITED' ||
    participant.participation_status === 'DISQUALIFIED'
  ) {
    return { valid: false, reason: 'Inactive or exited franchises cannot participate.' };
  }

  if (!challenge.eligible_participant_ids.includes(participant.id)) {
    return { valid: false, reason: 'Your franchise is not eligible for this challenge round.' };
  }

  const existing = challenge.submissions[participant.id];
  if (existing) {
    if (existing.submission_type === 'PASS') {
      return { valid: false, reason: 'You have already passed this challenge and cannot re-enter.' };
    }
    if (!allowEdit) {
      return { valid: false, reason: 'Duplicate submission rejected.' };
    }
  }

  // Validate numeric offer strictly
  if (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount) || Number.isNaN(rawAmount)) {
    return { valid: false, reason: 'Offer amount must be a valid number.' };
  }

  const amount = Math.round(rawAmount);
  if (amount <= 0) {
    return { valid: false, reason: 'Offer amount must be greater than zero.' };
  }

  if (amount % ELITE_CHALLENGE_BID_STEP !== 0) {
    return {
      valid: false,
      reason: `Offer must be in increments of ${formatCurrency(ELITE_CHALLENGE_BID_STEP)}.`,
    };
  }

  if (amount <= challenge.floor_bid) {
    return {
      valid: false,
      reason: `Final offer must be strictly greater than ${formatCurrency(challenge.floor_bid)}.`,
    };
  }

  // Squad capacity check
  const currentSquadCount = participant.squad?.length ?? 0;
  if (currentSquadCount >= settings.squad_size) {
    return { valid: false, reason: 'Your squad is already full.' };
  }

  // Overseas cap check when player is overseas
  if (isOverseasPlayer(challenge.player)) {
    const overseasCount = (participant.squad || []).filter(s =>
      isOverseasPlayer(s.player) || s.is_overseas
    ).length;
    if (overseasCount >= ELITE_CHALLENGE_MAX_OVERSEAS) {
      return {
        valid: false,
        reason: `Overseas limit reached (${ELITE_CHALLENGE_MAX_OVERSEAS} overseas players max).`,
      };
    }
  }

  // Purse & Smart Reserve rule check
  if (amount > participant.purse_remaining) {
    return {
      valid: false,
      reason: `Insufficient purse: ${formatCurrency(participant.purse_remaining)} remaining.`,
    };
  }

  const remainingEmptySlots = settings.squad_size - (currentSquadCount + 1);
  const minReservePerSlot = getMinReservePerSlot(settings.sport_type);
  const minReserveNeeded = remainingEmptySlots * minReservePerSlot;
  if (participant.purse_remaining - amount < minReserveNeeded) {
    return {
      valid: false,
      reason: `Reserve rule: keep at least ${formatCurrency(minReserveNeeded)} for ${remainingEmptySlots} remaining slot${remainingEmptySlots === 1 ? '' : 's'}.`,
    };
  }

  return { valid: true, normalizedAmount: amount };
}

/**
 * Resolves the current sealed round deterministically.
 */
export function evaluateEliteChallengeRound(
  challenge: EliteBidChallengeServerState,
  participantsMap: Map<string, Participant>,
  settings: RoomSettings
):
  | { outcome: 'WINNER'; winnerId: string; amount: number; results: EliteBidChallengeResultRow[] }
  | { outcome: 'TIE'; tiedParticipantIds: string[]; tiedAmount: number; results: EliteBidChallengeResultRow[] }
  | { outcome: 'ALL_PASS'; results: EliteBidChallengeResultRow[] } {
  const results: EliteBidChallengeResultRow[] = [];
  const validOffers: Array<{ participant_id: string; amount: number; row: EliteBidChallengeResultRow }> = [];

  for (const pid of challenge.eligible_participant_ids) {
    const p = participantsMap.get(pid);
    const sub: EliteBidSubmissionRecord | undefined = challenge.submissions[pid];
    const franchiseName = p?.team_name || p?.franchise?.name || sub?.franchise_name || p?.display_name || 'Franchise';
    const franchiseCode = p?.team_short_code || p?.franchise?.short_code || sub?.franchise_code || 'TM';
    const franchiseColor = p?.team_color || p?.franchise?.color || sub?.franchise_color || '#D6B65D';

    if (!sub || sub.submission_type === 'PASS') {
      results.push({
        participant_id: pid,
        franchise_name: franchiseName,
        franchise_code: franchiseCode,
        franchise_color: franchiseColor,
        submission_type: 'PASS',
        amount: null,
        is_valid: true,
        is_winner: false,
        is_tied: false,
        auto_passed: !sub,
      });
      continue;
    }

    // Re-validate against live server purse & squad limits at settlement time
    let isStillValid = sub.is_valid && typeof sub.amount === 'number' && sub.amount > challenge.floor_bid;
    let invalidReason: string | undefined;
    if (isStillValid && p) {
      const check = validateEliteOfferSubmission({
        challenge: { ...challenge, status: 'OPEN', deadline_at: Number.MAX_SAFE_INTEGER },
        participant: p,
        settings,
        rawAmount: sub.amount,
        now: 0,
        allowEdit: true,
      });
      if (!check.valid) {
        isStillValid = false;
        invalidReason = check.reason;
      }
    } else if (!p) {
      isStillValid = false;
      invalidReason = 'Franchise unavailable';
    }

    const row: EliteBidChallengeResultRow = {
      participant_id: pid,
      franchise_name: franchiseName,
      franchise_code: franchiseCode,
      franchise_color: franchiseColor,
      submission_type: isStillValid ? 'FINAL_OFFER' : 'PASS',
      amount: isStillValid ? sub.amount : null,
      is_valid: isStillValid,
      invalid_reason: invalidReason,
      is_winner: false,
      is_tied: false,
      auto_passed: false,
    };
    results.push(row);

    if (isStillValid && typeof sub.amount === 'number') {
      validOffers.push({ participant_id: pid, amount: sub.amount, row });
    }
  }

  if (validOffers.length === 0) {
    return { outcome: 'ALL_PASS', results };
  }

  const maxAmount = Math.max(...validOffers.map(o => o.amount));
  const leaders = validOffers.filter(o => o.amount === maxAmount);

  // Sort results cleanly: highest valid offers first, then PASSes alphabetically
  results.sort((a, b) => {
    const aa = a.amount ?? -1;
    const bb = b.amount ?? -1;
    if (bb !== aa) return bb - aa;
    return a.franchise_code.localeCompare(b.franchise_code);
  });

  if (leaders.length === 1) {
    leaders[0].row.is_winner = true;
    return {
      outcome: 'WINNER',
      winnerId: leaders[0].participant_id,
      amount: maxAmount,
      results,
    };
  }

  for (const leader of leaders) {
    leader.row.is_tied = true;
  }
  return {
    outcome: 'TIE',
    tiedParticipantIds: leaders.map(l => l.participant_id),
    tiedAmount: maxAmount,
    results,
  };
}

/**
 * Produces a strictly privacy-safe viewer payload.
 * NEVER leaks competitors' offer amounts or PASS/FINAL_OFFER choices while the round is open.
 */
export function sanitizeEliteChallengeForViewer(
  challenge: EliteBidChallengeServerState,
  viewerParticipantId: string | null | undefined,
  now: number = Date.now()
): EliteBidChallengePublicState {
  const isRevealed =
    challenge.status === 'REVEALED' ||
    challenge.status === 'SETTLED' ||
    challenge.status === 'RESUMED';

  const mySub = viewerParticipantId ? challenge.submissions[viewerParticipantId] : undefined;
  const respondedCount = challenge.eligible_participant_ids.filter(
    pid => Boolean(challenge.submissions[pid])
  ).length;
  const isEligible = Boolean(
    viewerParticipantId && challenge.eligible_participant_ids.includes(viewerParticipantId)
  );

  return {
    challenge_id: challenge.challenge_id,
    room_code: challenge.room_code,
    player_id: challenge.player_id,
    player: challenge.player,
    status: challenge.status,
    trigger_live_bid: challenge.trigger_live_bid,
    original_bidder_id: challenge.original_bidder_id,
    floor_bid: challenge.floor_bid,
    tie_breaker_round: challenge.tie_breaker_round,
    started_at: challenge.started_at,
    deadline_at: challenge.deadline_at,
    duration_ms: challenge.duration_ms,
    server_time: now,
    eligible_participant_ids: [...challenge.eligible_participant_ids],
    total_eligible_count: challenge.eligible_participant_ids.length,
    responded_count: respondedCount,
    is_viewer_eligible: isEligible,
    my_submission: mySub
      ? {
          submission_type: mySub.submission_type,
          amount: mySub.amount,
          submitted_at: mySub.submitted_at,
          can_edit:
            !isRevealed &&
            mySub.submission_type === 'FINAL_OFFER' &&
            now <= challenge.deadline_at,
        }
      : null,
    results: isRevealed ? challenge.results || [] : null,
    winner_participant_id: isRevealed ? challenge.winner_participant_id : null,
    winner_franchise_name: isRevealed ? challenge.winner_franchise_name : null,
    winner_franchise_code: isRevealed ? challenge.winner_franchise_code : null,
    winner_franchise_color: isRevealed ? challenge.winner_franchise_color : null,
    winning_amount: isRevealed ? challenge.winning_amount : null,
    resolution_reason: isRevealed ? challenge.resolution_reason : null,
    tied_franchise_codes:
      challenge.status === 'TIE_BREAKER' ? challenge.tied_franchise_codes || [] : [],
  };
}
