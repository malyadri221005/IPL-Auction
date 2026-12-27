'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  Swords,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import type {
  EliteBidChallengePublicState,
  Participant,
  RoomSettings,
} from '@/shared/types';
import {
  ELITE_CHALLENGE_BID_STEP,
  computeMaxAffordableOffer,
} from '@/shared/elite-bid-challenge';
import { formatCurrency } from '@/shared/constants';
import { PlayerPortrait } from './PlayerPortrait';

interface EliteBidChallengeModalProps {
  challenge: EliteBidChallengePublicState;
  currentUser: Participant | null;
  settings: RoomSettings;
  isHost: boolean;
  isSpectator: boolean;
  remainingMs: number | null;
  onSubmitOffer: (amount: number) => void;
  onSubmitPass: () => void;
}

export const EliteBidChallengeModal: React.FC<EliteBidChallengeModalProps> = ({
  challenge,
  currentUser,
  settings,
  isHost,
  isSpectator,
  remainingMs,
  onSubmitOffer,
  onSubmitPass,
}) => {
  const isOpen = challenge.status === 'OPEN' || challenge.status === 'TIE_BREAKER';
  const isTieBreaker = challenge.status === 'TIE_BREAKER';
  const isRevealed =
    challenge.status === 'REVEALED' ||
    challenge.status === 'SETTLED' ||
    challenge.status === 'RESUMED';

  const maxAffordable = useMemo(
    () => computeMaxAffordableOffer(currentUser, settings),
    [currentUser, settings]
  );

  // Default offer input in Crores (minimum valid next step above floor_bid)
  const minOffer = challenge.floor_bid + ELITE_CHALLENGE_BID_STEP;
  const [offerCrInput, setOfferCrInput] = useState<string>(
    (minOffer / 1_00_00_000).toFixed(2)
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmingPass, setConfirmingPass] = useState(false);

  // Reset input neatly whenever round/floor changes or server-saved offer updates
  const myOfferType = challenge.my_submission?.submission_type;
  const myOfferAmount = challenge.my_submission?.amount ?? null;
  useEffect(() => {
    setLocalError(null);
    setConfirmingPass(false);
    if (myOfferType === 'FINAL_OFFER' && myOfferAmount !== null) {
      setOfferCrInput((myOfferAmount / 1_00_00_000).toFixed(2));
    } else {
      setOfferCrInput(((challenge.floor_bid + ELITE_CHALLENGE_BID_STEP) / 1_00_00_000).toFixed(2));
    }
  }, [challenge.challenge_id, challenge.tie_breaker_round, challenge.floor_bid, myOfferType, myOfferAmount]);

  // Synchronized server countdown (uses latest server tick or deadline_at + drift-free delta)
  const [liveRemainingMs, setLiveRemainingMs] = useState<number>(() =>
    Math.max(0, challenge.deadline_at - challenge.server_time)
  );

  useEffect(() => {
    if (typeof remainingMs === 'number') {
      setLiveRemainingMs(Math.max(0, remainingMs));
    }
  }, [remainingMs]);

  useEffect(() => {
    if (!isOpen) return;
    const offset = challenge.server_time - Date.now();
    const tick = () => {
      const serverNow = Date.now() + offset;
      setLiveRemainingMs(Math.max(0, challenge.deadline_at - serverNow));
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [isOpen, challenge.deadline_at, challenge.server_time]);

  const remainingSec = Math.ceil(liveRemainingMs / 1000);
  const progressPct = Math.min(
    100,
    Math.max(0, (liveRemainingMs / Math.max(challenge.duration_ms || 30_000, 1)) * 100)
  );
  const isUrgent = isOpen && remainingSec <= 5;

  const mySub = challenge.my_submission;
  const hasPassed = mySub?.submission_type === 'PASS';
  const hasOffer = mySub?.submission_type === 'FINAL_OFFER';
  const canSubmit =
    isOpen &&
    !isSpectator &&
    challenge.is_viewer_eligible &&
    !hasPassed &&
    liveRemainingMs > 0;

  const parsedOfferAmount = useMemo(() => {
    const cleaned = offerCrInput.trim();
    if (!cleaned) return NaN;
    const cr = Number(cleaned);
    if (!Number.isFinite(cr) || cr <= 0) return NaN;
    return Math.round(cr * 1_00_00_000);
  }, [offerCrInput]);

  const handleFinalOfferClick = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLocalError(null);
    if (!canSubmit) return;

    if (Number.isNaN(parsedOfferAmount)) {
      setLocalError('Enter a valid amount in ₹ Crore.');
      return;
    }
    if (parsedOfferAmount <= challenge.floor_bid) {
      setLocalError(`Final offer must be greater than ${formatCurrency(challenge.floor_bid)}.`);
      return;
    }
    if (parsedOfferAmount % ELITE_CHALLENGE_BID_STEP !== 0) {
      setLocalError(`Use increments of ${formatCurrency(ELITE_CHALLENGE_BID_STEP)} (e.g. 18.25, 18.50, 19.00).`);
      return;
    }
    if (parsedOfferAmount > maxAffordable) {
      setLocalError(`Exceeds your max affordable offer of ${formatCurrency(maxAffordable)} (purse & reserve rule).`);
      return;
    }

    onSubmitOffer(parsedOfferAmount);
    setConfirmingPass(false);
  };

  const handleQuickBump = (bumpInr: number) => {
    const base = !Number.isNaN(parsedOfferAmount) && parsedOfferAmount >= challenge.floor_bid
      ? parsedOfferAmount
      : challenge.floor_bid;
    const next = Math.min(maxAffordable || base + bumpInr, base + bumpInr);
    const aligned = Math.floor(next / ELITE_CHALLENGE_BID_STEP) * ELITE_CHALLENGE_BID_STEP;
    setOfferCrInput((aligned / 1_00_00_000).toFixed(2));
    setLocalError(null);
  };

  const franchiseName =
    currentUser?.team_name || currentUser?.franchise?.name || currentUser?.display_name || 'Your Franchise';
  const franchiseCode =
    currentUser?.team_short_code || currentUser?.franchise?.short_code || 'TM';
  const franchiseColor =
    currentUser?.team_color || currentUser?.franchise?.color || '#D6B65D';

  const playerCountry = challenge.player.country || challenge.player.nationality || 'India';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Elite Bid Challenge"
      data-testid="elite-bid-challenge-modal"
    >
      <div className="relative w-full max-w-2xl rounded-2xl border border-[#D6B65D]/60 bg-gradient-to-b from-[#13110C] via-[#0D0E13] to-[#08090D] shadow-[0_28px_90px_rgba(0,0,0,0.85),0_0_45px_rgba(214,182,93,0.16)] overflow-hidden my-auto">
        {/* Top metallic bar */}
        <div
          className={`h-1 w-full ${
            isTieBreaker
              ? 'bg-gradient-to-r from-red-500 via-[#F3D88B] to-red-500'
              : 'bg-gradient-to-r from-[#C29B3E] via-[#F7E39F] to-[#C29B3E]'
          }`}
        />

        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                isTieBreaker
                  ? 'bg-red-500/15 border-red-400/50 text-red-300'
                  : 'bg-[#D6B65D]/15 border-[#D6B65D]/50 text-[#F3D88B]'
              }`}
            >
              {isTieBreaker ? <Swords className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-lg sm:text-2xl font-black tracking-wide text-[#F4F0E6] leading-none">
                  ELITE BID CHALLENGE
                </h2>
                <span
                  className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    isTieBreaker
                      ? 'bg-red-500/20 border-red-400/50 text-red-200'
                      : isRevealed
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                      : 'bg-[#D6B65D]/15 border-[#D6B65D]/45 text-[#F3D88B]'
                  }`}
                >
                  {isTieBreaker
                    ? `Tie-Breaker R${challenge.tie_breaker_round}`
                    : isRevealed
                    ? challenge.status === 'SETTLED'
                      ? 'Winner Announced'
                      : 'Round Resumed'
                    : 'Sealed Bids'}
                </span>
              </div>
              <p className="text-[11px] text-[#A6A29A] mt-0.5 flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-[#D6B65D] shrink-0" />
                <span>
                  {isRevealed
                    ? 'All sealed submissions revealed.'
                    : isTieBreaker
                    ? `Sudden death between ${challenge.tied_franchise_codes.join(' · ')} above ${formatCurrency(challenge.floor_bid)}`
                    : 'All offers stay private until the countdown closes.'}
                </span>
              </p>
            </div>
          </div>

          {/* Server-Controlled Countdown */}
          {isOpen && (
            <div
              className={`px-3 py-1.5 rounded-xl border text-center shrink-0 min-w-[68px] ${
                isUrgent
                  ? 'bg-red-500/20 border-red-400/60 text-red-200 animate-pulse'
                  : 'bg-[#17140D] border-[#D6B65D]/45 text-[#F3D88B]'
              }`}
            >
              <div className="flex items-center justify-center gap-1 text-[9px] uppercase font-bold tracking-wider opacity-80">
                <Clock className="w-3 h-3" />
                <span>Left</span>
              </div>
              <div className="font-mono text-xl font-black leading-none mt-0.5">
                {remainingSec}s
              </div>
            </div>
          )}
        </div>

        {/* Countdown Progress Bar */}
        {isOpen && (
          <div className="h-1 w-full bg-white/5 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                isUrgent ? 'bg-red-500' : 'bg-gradient-to-r from-[#C29B3E] to-[#F7E39F]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        <div className="p-4 sm:p-6 space-y-4">
          {/* Player Banner */}
          <div className="flex items-center gap-3.5 p-3 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="w-16 sm:w-20 shrink-0">
              <PlayerPortrait player={challenge.player} aspectRatio="4/5" variant="compact" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#D6B65D]/15 border border-[#D6B65D]/40 text-[#F3D88B]">
                  {challenge.player.role}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A6A29A]">
                  {playerCountry}
                </span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-black text-[#F4F0E6] truncate mt-1">
                {challenge.player.name}
              </h3>
              <div className="flex items-center gap-4 mt-1 text-xs">
                <div>
                  <span className="text-[#8E8A81] mr-1">
                    {isTieBreaker ? 'Tied High:' : 'Live Bid:'}
                  </span>
                  <span className="font-mono font-black text-[#F3D88B]">
                    {formatCurrency(challenge.floor_bid)}
                  </span>
                </div>
                {isOpen && (
                  <div className="text-[#A6A29A]">
                    <span className="font-mono font-bold text-white">
                      {challenge.responded_count}/{challenge.total_eligible_count}
                    </span>{' '}
                    responded
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ======================== OPEN / TIE-BREAKER VIEW ======================== */}
          {isOpen && (
            <>
              {isSpectator || !challenge.is_viewer_eligible ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center space-y-1.5">
                  <p className="text-sm font-bold text-[#F4F0E6]">
                    {isSpectator
                      ? 'Spectator View — Sealed Round In Progress'
                      : isTieBreaker
                      ? 'Your franchise is not part of this sudden-death tie-breaker.'
                      : 'Your franchise is not eligible to submit in this round.'}
                  </p>
                  <p className="text-xs text-[#A6A29A]">
                    {isHost
                      ? `Host Status: ${challenge.responded_count} of ${challenge.total_eligible_count} eligible franchises responded.`
                      : 'Results will be revealed automatically when the countdown expires.'}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#D6B65D]/35 bg-[#121318]/90 p-4 space-y-3.5">
                  {/* Own Franchise Purse Summary */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center font-display font-black text-xs text-white shrink-0 border border-white/20"
                        style={{ backgroundColor: franchiseColor }}
                      >
                        {franchiseCode}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#F4F0E6] truncate">
                          {franchiseName}
                        </div>
                        <div className="text-[10.5px] text-[#A6A29A]">
                          Purse:{' '}
                          <strong className="text-[#F4F0E6] font-mono">
                            {formatCurrency(currentUser?.purse_remaining ?? 0)}
                          </strong>
                          {' · '}Max Offer:{' '}
                          <strong className="text-[#F3D88B] font-mono">
                            {formatCurrency(maxAffordable)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {mySub && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                          hasPassed
                            ? 'bg-red-500/15 border-red-400/40 text-red-300'
                            : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {hasPassed
                          ? 'PASS Locked'
                          : `Offer Saved: ${formatCurrency(mySub.amount ?? 0)}`}
                      </span>
                    )}
                  </div>

                  {hasPassed ? (
                    <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-400/30 text-center text-xs text-red-200">
                      You have selected <strong>PASS</strong> for this challenge. Waiting for the countdown to reveal all submissions.
                    </div>
                  ) : (
                    <form onSubmit={handleFinalOfferClick} className="space-y-3">
                      <div>
                        <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#A6A29A] mb-1.5">
                          Your Sealed Final Offer (₹ Crore — must exceed {formatCurrency(challenge.floor_bid)})
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D6B65D] font-bold text-sm">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="0.25"
                              min={((challenge.floor_bid + ELITE_CHALLENGE_BID_STEP) / 1_00_00_000).toFixed(2)}
                              max={(maxAffordable / 1_00_00_000).toFixed(2)}
                              value={offerCrInput}
                              onChange={e => {
                                setOfferCrInput(e.target.value);
                                setLocalError(null);
                              }}
                              disabled={!canSubmit}
                              className="w-full h-11 rounded-xl bg-[#08090C] border border-[#D6B65D]/40 focus:border-[#F3D88B] outline-none pl-8 pr-12 font-mono text-base font-black text-[#F4F0E6]"
                              placeholder="19.00"
                            />
                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#8E8A81]">
                              Cr
                            </span>
                          </div>
                        </div>

                        {/* Quick increment buttons */}
                        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                          {[
                            { label: '+₹50L', val: 50_00_000 },
                            { label: '+₹1 Cr', val: 1_00_00_000 },
                            { label: '+₹2 Cr', val: 2_00_00_000 },
                            { label: '+₹5 Cr', val: 5_00_00_000 },
                          ].map(b => (
                            <button
                              key={b.label}
                              type="button"
                              disabled={!canSubmit}
                              onClick={() => handleQuickBump(b.val)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-[#D6B65D]/20 border border-white/10 hover:border-[#D6B65D]/45 text-[11px] font-bold text-[#F4F0E6] transition-colors cursor-pointer"
                            >
                              {b.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {localError && (
                        <div className="flex items-center gap-1.5 text-xs text-red-300 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{localError}</span>
                        </div>
                      )}

                      {confirmingPass ? (
                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-400/40 flex items-center justify-between gap-3 flex-wrap">
                          <span className="text-xs text-red-200 font-semibold">
                            Confirm <strong>PASS</strong>? You cannot re-enter this challenge.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmingPass(false)}
                              className="px-3 py-1.5 rounded-lg border border-white/15 text-xs font-bold text-[#F4F0E6] hover:bg-white/10 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmingPass(false);
                                onSubmitPass();
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Confirm PASS
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                          <button
                            type="submit"
                            disabled={!canSubmit || maxAffordable <= challenge.floor_bid}
                            className="sm:col-span-2 h-11 rounded-full bg-gradient-to-r from-[#E6C96F] via-[#D6B65D] to-[#C49D3D] hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed text-[#141007] font-extrabold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-1.5 shadow-[0_6px_22px_rgba(214,182,93,0.3)] cursor-pointer transition-all active:scale-[0.98]"
                          >
                            <span>{hasOffer ? 'UPDATE FINAL OFFER' : 'FINAL OFFER'}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            disabled={!canSubmit}
                            onClick={() => setConfirmingPass(true)}
                            className="h-11 rounded-full border border-red-500/45 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed text-red-200 font-extrabold text-xs sm:text-sm tracking-wide cursor-pointer transition-colors"
                          >
                            PASS
                          </button>
                        </div>
                      )}
                      {hasOffer && (
                        <p className="text-[10.5px] text-emerald-300/90 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Offer sealed &amp; private. You may update your FINAL OFFER until the timer hits 0s.</span>
                        </p>
                      )}
                    </form>
                  )}
                </div>
              )}
            </>
          )}

          {/* ======================== RESULTS REVEAL VIEW ======================== */}
          {isRevealed && (
            <div className="space-y-3.5">
              {challenge.status === 'SETTLED' && challenge.winner_franchise_code ? (
                <div className="rounded-xl border border-[#D6B65D]/60 bg-gradient-to-r from-[#241C0A] via-[#1A160D] to-[#241C0A] p-4 text-center space-y-1 shadow-[0_0_30px_rgba(214,182,93,0.2)]">
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#F3D88B]">
                    Elite Bid Challenge Winner
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-black text-[#F4F0E6]">
                    {challenge.winner_franchise_name} ({challenge.winner_franchise_code})
                  </div>
                  <div className="font-mono text-xl font-black text-[#F3D88B]">
                    SOLD FOR {formatCurrency(challenge.winning_amount ?? 0)}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-4 text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-200">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Resuming Live Auction</span>
                  </div>
                  <p className="text-xs text-[#F4F0E6]/90">
                    {challenge.resolution_reason || `No valid offers received. Bidding resumes at ${formatCurrency(challenge.trigger_live_bid)}.`}
                  </p>
                </div>
              )}

              {/* Revealed Submissions Table */}
              <div className="rounded-xl border border-white/10 bg-[#0A0B0F] overflow-hidden">
                <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#8E8A81]">
                  <span>Franchise</span>
                  <span>Sealed Decision</span>
                </div>
                <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto">
                  {(challenge.results || []).map(row => (
                    <div
                      key={row.participant_id}
                      className={`px-3.5 py-2.5 flex items-center justify-between text-xs ${
                        row.is_winner ? 'bg-[#D6B65D]/15' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-6 h-6 rounded-md flex items-center justify-center font-display font-black text-[10px] text-white shrink-0"
                          style={{ backgroundColor: row.franchise_color }}
                        >
                          {row.franchise_code}
                        </span>
                        <span className="font-bold text-[#F4F0E6] truncate">
                          {row.franchise_name}
                        </span>
                        {row.is_winner && (
                          <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#D6B65D] text-[#141007]">
                            WINNER
                          </span>
                        )}
                      </div>

                      <div className="font-mono font-black shrink-0 ml-2">
                        {row.submission_type === 'FINAL_OFFER' && row.amount !== null ? (
                          <span className={row.is_winner ? 'text-[#F3D88B]' : 'text-[#F4F0E6]'}>
                            {formatCurrency(row.amount)}
                          </span>
                        ) : (
                          <span className="text-[#8E8A81] text-[11px] font-bold">
                            {row.auto_passed ? 'PASS (Timeout)' : 'PASS'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
