'use client';

import React from 'react';
import { AuctionState, MiniAuctionRoomState, Participant, RoomSettings } from '@/shared/types';
import { BID_INCREMENTS, PKL_BID_INCREMENTS, formatCurrency } from '@/shared/constants';
import { getBidButtonStatus } from '@/shared/validation';
import { soundManager } from '@/lib/sound';

interface StickyBidDockProps {
  participant: Participant | null;
  auctionState: AuctionState;
  settings: RoomSettings;
  miniAuctionState?: MiniAuctionRoomState | null;
  onBid: (incrementOrAmount: number, isExplicitAmount?: boolean) => void;
  onWithdraw: () => void;
}

export const StickyBidDock: React.FC<StickyBidDockProps> = ({
  participant,
  auctionState,
  settings,
  miniAuctionState,
  onBid,
  onWithdraw,
}) => {
  const isPaused = Boolean(auctionState.is_paused);
  const isBiddingActive = auctionState.phase === 'bidding' && !isPaused;
  const hasWithdrawn =
    participant?.has_withdrawn_current ||
    (participant?.id ? auctionState.passed_participant_ids?.includes(participant.id) : false) ||
    false;
  const isLeading = auctionState.current_bidder_id === participant?.id;

  const handleBidClick = (increment: number) => {
    soundManager.playBidTick();
    onBid(increment, false);
  };

  const handleWithdrawClick = () => {
    soundManager.vibrate(50);
    onWithdraw();
  };

  const isPkl = settings?.sport_type === 'PKL';
  const increments = isPkl ? PKL_BID_INCREMENTS : BID_INCREMENTS;

  return (
    <div
      data-testid="bidding-dock"
      data-sport={isPkl ? 'PKL' : 'IPL'}
      className="fixed bottom-0 left-0 right-0 z-40 w-full bg-[#0A0B0D]/95 backdrop-blur-md border-t border-night-border/80 px-2 sm:px-6 pt-2 sm:pt-2.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] shadow-[0_-12px_32px_rgba(0,0,0,0.75)]"
    >
      <div className="max-w-4xl mx-auto flex flex-col gap-1.5 sm:gap-2">
        {/* Buttons Grid - All 4 Controls Always in One Single Horizontal Strip */}
        <div className="grid grid-cols-4 gap-1 sm:gap-3 w-full">
          {increments.map(({ label, amount }) => {
            const status = getBidButtonStatus(participant, auctionState, settings, amount, miniAuctionState);
            const isDisabled = !isBiddingActive || status.disabled || hasWithdrawn;

            return (
              <button
                key={label}
                type="button"
                disabled={isDisabled}
                onClick={() => handleBidClick(amount)}
                title={status.reason}
                className={`relative group min-w-0 w-full overflow-hidden flex flex-col items-center justify-center min-h-[52px] sm:min-h-[60px] rounded-xl px-1 sm:px-2.5 py-1 transition-all duration-150 select-none ${
                  isDisabled
                    ? 'bg-night-raised/50 border border-night-border/40 opacity-40 cursor-not-allowed'
                    : 'bg-flare hover:bg-flare-hover active:scale-[0.98] text-white font-bold shadow-flare'
                }`}
              >
                <span className="font-display text-xs min-[375px]:text-sm sm:text-xl font-black tracking-tight leading-tight whitespace-nowrap">
                  {label}
                </span>
                <span className="text-[9px] min-[375px]:text-[10px] sm:text-[11px] font-semibold tabular-nums opacity-90 truncate max-w-full">
                  = {formatCurrency(status.targetAmount)}
                </span>

                {isDisabled && status.reason && (
                  <span className="hidden group-hover:block absolute -top-8 left-1/2 -translate-x-1/2 bg-black/90 text-[10px] text-white px-2 py-0.5 rounded whitespace-nowrap pointer-events-none z-20">
                    {status.reason}
                  </span>
                )}
              </button>
            );
          })}

          {/* 4th Control: PASS / WITHDRAW Button */}
          {(() => {
            const isWithdrawDisabled = !isBiddingActive || hasWithdrawn || isLeading;
            const withdrawReason = hasWithdrawn
              ? 'You have already passed on this player'
              : isLeading
              ? 'Cannot pass while highest bidder'
              : !isBiddingActive
              ? 'Bidding is not active'
              : 'Pass / Withdraw from this player';

            return (
              <button
                type="button"
                disabled={isWithdrawDisabled}
                onClick={handleWithdrawClick}
                title={withdrawReason}
                className={`relative group min-w-0 w-full overflow-hidden flex flex-col items-center justify-center min-h-[52px] sm:min-h-[60px] rounded-xl px-1 sm:px-2.5 py-1 transition-all duration-150 select-none ${
                  isWithdrawDisabled
                    ? 'bg-red-950/20 text-red-400/40 border border-red-900/40 opacity-40 cursor-not-allowed'
                    : 'bg-hammer/25 hover:bg-hammer/40 text-red-300 border-2 border-hammer active:scale-[0.98] shadow-sm'
                }`}
              >
                <span className="font-display text-[10px] min-[375px]:text-[11px] sm:text-sm md:text-base font-black tracking-tight leading-[1.08] uppercase text-center sm:whitespace-nowrap max-w-full">
                  {hasWithdrawn ? 'PASSED' : 'PASS / WITHDRAW'}
                </span>
                <span className="text-[8.5px] min-[375px]:text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-red-300/80 truncate max-w-full mt-0.5">
                  {hasWithdrawn ? 'WITHDRAWN' : 'DECLINE'}
                </span>

                {isWithdrawDisabled && withdrawReason && (
                  <span className="hidden group-hover:block absolute -top-8 left-1/2 -translate-x-1/2 bg-black/90 text-[10px] text-white px-2 py-0.5 rounded whitespace-nowrap pointer-events-none z-20">
                    {withdrawReason}
                  </span>
                )}
              </button>
            );
          })()}
        </div>

        {/* Bottom Status Row */}
        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs min-w-0">
          <div className="text-floodlight-muted truncate text-[10.5px] sm:text-xs min-w-0 flex-1">
            {isPaused ? (
              <span className="text-amber-400 font-bold">Auction paused — waiting for host to resume</span>
            ) : hasWithdrawn ? (
              <span className="text-hammer font-semibold">You have passed on this player</span>
            ) : isLeading ? (
              <span className="text-turf font-bold">You hold the highest bid</span>
            ) : auctionState.phase === 'announcing' ? (
              <span className="text-flare font-bold">Announcing player profile &amp; base price...</span>
            ) : !isBiddingActive ? (
              <span>Bidding paused or awaiting player</span>
            ) : (
              <span>
                {settings?.sport_type === 'PKL'
                  ? 'Reserve required: ₹9L per remaining empty slot'
                  : 'Reserve required: ₹20L per remaining empty slot'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {(auctionState.total_eligible_passers ?? 0) > 0 && (
              <div
                className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-night-border/50 border border-night-border text-[10px] sm:text-xs font-mono font-medium flex items-center gap-1.5 whitespace-nowrap"
                title={`${auctionState.pass_count ?? 0} of ${auctionState.total_eligible_passers} managers passed`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${(auctionState.pass_count ?? 0) > 0 ? 'bg-amber-400 animate-pulse' : 'bg-floodlight-muted'}`} />
                <span className="text-floodlight font-bold">{auctionState.pass_count ?? 0}/{auctionState.total_eligible_passers}</span>
                <span className="text-floodlight-muted">Passed</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
