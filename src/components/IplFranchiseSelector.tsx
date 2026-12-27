'use client';

import React from 'react';
import { OFFICIAL_IPL_FRANCHISES } from '@/shared/constants';
import { FranchiseIdentity, Participant } from '@/shared/types';
import { FranchiseLogo } from '@/components/FranchiseLogo';
import { Check, Lock, ShieldCheck } from 'lucide-react';

interface IplFranchiseSelectorProps {
  participants: Participant[];
  currentUserId: string;
  isSpectator: boolean;
  onSelectFranchise: (franchise: FranchiseIdentity) => void;
}

export const IplFranchiseSelector: React.FC<IplFranchiseSelectorProps> = ({
  participants,
  currentUserId,
  isSpectator,
  onSelectFranchise,
}) => {
  const currentUser = participants.find(p => p.id === currentUserId) || null;
  const myFranchiseId = currentUser?.franchise?.id?.toLowerCase() || null;
  const myFranchiseCode = currentUser?.franchise?.short_code || null;
  const hasLockedFranchise = Boolean(myFranchiseId);

  // Map franchise ID / short_code -> claiming participant
  const occupiedByFranchise = new Map<string, Participant>();
  for (const p of participants) {
    if (p.is_spectator || p.has_exited || p.participation_status === 'EXITED' || p.participation_status === 'DISQUALIFIED') continue;
    if (p.franchise?.id) {
      occupiedByFranchise.set(p.franchise.id.toLowerCase(), p);
    }
    if (p.franchise?.short_code) {
      occupiedByFranchise.set(p.franchise.short_code.toUpperCase(), p);
    }
  }

  const claimedCount = OFFICIAL_IPL_FRANCHISES.filter(f =>
    occupiedByFranchise.has(f.id.toLowerCase()) ||
    occupiedByFranchise.has(f.short_code.toUpperCase())
  ).length;
  const allOccupied = claimedCount >= OFFICIAL_IPL_FRANCHISES.length;

  return (
    <div
      data-testid="ipl-franchise-selector"
      className="scoreboard-panel rounded-2xl border border-sky-400/25 p-4 sm:p-6 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-night-border">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-floodlight">
              Select Your Official IPL Franchise
            </h2>
          </div>
          <p className="text-xs text-floodlight-muted mt-0.5">
            One manager per franchise. Custom team names are disabled in IPL 2027 Mini Auction.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-night-raised border border-night-border text-floodlight tabular-nums">
            <strong className="text-sky-300">{claimedCount}</strong> / {OFFICIAL_IPL_FRANCHISES.length} Occupied
          </span>
          <span className={`px-2.5 py-1 rounded-full border tabular-nums ${
            allOccupied
              ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
              : 'bg-turf/10 border-turf/30 text-turf'
          }`}>
            {allOccupied ? 'All 10 Franchises Occupied' : `${OFFICIAL_IPL_FRANCHISES.length - claimedCount} Available`}
          </span>
        </div>
      </div>

      {hasLockedFranchise && myFranchiseCode && (
        <div className="p-3 rounded-xl bg-turf/10 border border-turf/30 text-xs text-turf flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            Franchise locked: <strong className="text-floodlight">{myFranchiseCode}</strong>. One franchise per manager in IPL 2027 Mini Auction.
          </span>
        </div>
      )}

      {isSpectator && (
        <div className="p-3 rounded-xl bg-night-raised border border-night-border text-xs text-floodlight-muted">
          You are currently in <strong className="text-floodlight">Spectator Mode</strong>. Switch to Manager mode above to claim a franchise.
        </div>
      )}

      {/* 10 Official Franchises Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {OFFICIAL_IPL_FRANCHISES.map(franchise => {
          const occupant =
            occupiedByFranchise.get(franchise.id.toLowerCase()) ||
            occupiedByFranchise.get(franchise.short_code.toUpperCase()) ||
            null;

          const isSelectedByMe =
            myFranchiseId === franchise.id.toLowerCase() ||
            occupant?.id === currentUserId;
          const isOccupiedByOther = Boolean(occupant && occupant.id !== currentUserId);
          const isLockedOutByOwnSelection = hasLockedFranchise && !isSelectedByMe;
          const isDisabled = isSpectator || isOccupiedByOther || isLockedOutByOwnSelection;

          return (
            <button
              key={franchise.id}
              type="button"
              disabled={isDisabled}
              data-franchise-code={franchise.short_code}
              data-franchise-status={
                isSelectedByMe ? 'selected' : isOccupiedByOther ? 'occupied' : 'available'
              }
              onClick={() => {
                if (!isDisabled && !isSelectedByMe) {
                  onSelectFranchise(franchise);
                }
              }}
              style={{
                borderColor: isSelectedByMe
                  ? franchise.color
                  : isOccupiedByOther
                    ? 'rgba(255,255,255,0.06)'
                    : `${franchise.color}45`,
              }}
              className={`group relative rounded-xl border p-3.5 text-left transition-all flex flex-col justify-between min-h-[136px] ${
                isSelectedByMe
                  ? 'bg-[#171920] ring-2 ring-offset-0 shadow-md'
                  : isOccupiedByOther
                    ? 'bg-night/60 opacity-55 cursor-not-allowed'
                    : isSpectator
                      ? 'bg-night-raised/50 opacity-70 cursor-not-allowed'
                      : 'bg-night-raised hover:bg-[#1E2026] hover:-translate-y-0.5 cursor-pointer'
              }`}
            >
              {/* Top Color Accent Strip */}
              <div
                className="absolute top-0 left-3 right-3 h-[2px] rounded-full"
                style={{
                  backgroundColor: isOccupiedByOther ? '#3A3B40' : franchise.color,
                }}
              />

              {/* Top Row: Logo + Status Badge */}
              <div className="flex items-start justify-between gap-2">
                <FranchiseLogo
                  shortCode={franchise.short_code}
                  size={40}
                  color={franchise.color}
                />

                {isSelectedByMe ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-turf/20 border border-turf/50 text-turf text-[10px] font-black uppercase">
                    <Check className="w-3 h-3" />
                    Selected
                  </span>
                ) : isOccupiedByOther ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-floodlight-subtle text-[10px] font-bold uppercase">
                    <Lock className="w-2.5 h-2.5" />
                    Occupied
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sky-400/10 border border-sky-400/25 text-sky-300 text-[10px] font-bold uppercase">
                    Available
                  </span>
                )}
              </div>

              {/* Bottom Row: Franchise Name, Short Code & Occupant */}
              <div className="mt-3">
                <div className="font-display text-lg font-black tracking-wide text-floodlight leading-none">
                  {franchise.short_code}
                </div>
                <div className="text-[11px] font-semibold text-floodlight-muted mt-1 line-clamp-1">
                  {franchise.name}
                </div>
                <div className="mt-1.5 text-[10px] truncate">
                  {isSelectedByMe ? (
                    <span className="text-turf font-bold">Your Franchise (Locked)</span>
                  ) : isOccupiedByOther && occupant ? (
                    <span className="text-floodlight-subtle">
                      Manager: <strong className="text-floodlight-muted">{occupant.display_name}</strong>
                    </span>
                  ) : isLockedOutByOwnSelection ? (
                    <span className="text-floodlight-subtle">
                      Locked to {myFranchiseCode}
                    </span>
                  ) : (
                    <span className="text-floodlight-subtle group-hover:text-sky-300 transition-colors">
                      Click to claim
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
