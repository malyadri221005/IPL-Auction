'use client';

import React from 'react';
import { FranchiseIdentity, MiniAuctionRoomState, Participant, RoomSettings } from '@/shared/types';
import { formatCurrency, MAX_MINI_AUCTION_MANAGERS, OFFICIAL_IPL_FRANCHISES } from '@/shared/constants';
import { isActiveMiniAuctionManager } from '@/shared/ipl-2027-mini-backend';
import { IplFranchiseSelector } from '@/components/IplFranchiseSelector';
import { FranchiseLogo } from '@/components/FranchiseLogo';
import {
  Copy,
  Check,
  Share2,
  Crown,
  Users,
  Eye,
  Settings,
  Database,
  Wallet,
  Layers,
  AlertCircle,
} from 'lucide-react';

interface MiniAuctionLobbySetupProps {
  roomCode: string;
  roomName?: string;
  participants: Participant[];
  currentUser: Participant | null;
  currentUserId: string;
  settings: RoomSettings;
  miniAuctionState?: MiniAuctionRoomState | null;
  isHost: boolean;
  isSpectator: boolean;
  copiedCode: boolean;
  canStart: boolean;
  startValidationMessage: string | null;
  onCopyCode: () => void;
  onShareWhatsApp: () => void;
  onToggleSpectator: (spectator: boolean) => void;
  onSelectFranchise: (franchise: FranchiseIdentity) => void;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onStartAuction: () => void;
}

export const MiniAuctionLobbySetup: React.FC<MiniAuctionLobbySetupProps> = ({
  roomCode,
  roomName,
  participants,
  currentUser,
  currentUserId,
  settings,
  miniAuctionState,
  isHost,
  isSpectator,
  copiedCode,
  canStart,
  startValidationMessage,
  onCopyCode,
  onShareWhatsApp,
  onToggleSpectator,
  onSelectFranchise,
  onUpdateSettings,
  onStartAuction,
}) => {
  const hostParticipant = participants.find(p => p.is_host) || null;
  const selectedFranchise = currentUser?.franchise || null;
  const activeManagersInRoom = participants.filter(isActiveMiniAuctionManager);
  const managerCount = activeManagersInRoom.length;
  const spectatorCount = participants.filter(p => p.is_spectator || p.role === 'spectator').length;
  const activeFranchiseManagers = activeManagersInRoom.filter(p => Boolean(p.franchise));
  const claimedCount = activeFranchiseManagers.length;
  const availableCount = Math.max(0, OFFICIAL_IPL_FRANCHISES.length - claimedCount);
  const isLobbyFull = managerCount >= MAX_MINI_AUCTION_MANAGERS || claimedCount >= MAX_MINI_AUCTION_MANAGERS;
  const isConfigPending = !miniAuctionState || miniAuctionState.configOrigin === 'PENDING_OFFICIAL';
  const franchisePreview = selectedFranchise
    ? miniAuctionState?.franchises[selectedFranchise.id.toLowerCase()]
    : undefined;

  return (
    <div data-testid="mini-auction-room-setup" className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5 w-full">
      {/* Top Overview Grid: Room Summary + Invitation + Host Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Room & Format Summary Card */}
        <div className="lg:col-span-7 scoreboard-panel rounded-2xl border border-sky-400/25 p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[10px] font-black uppercase tracking-widest mb-2">
                <span>IPL 2027 Mini Auction</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-floodlight tracking-tight">
                {roomName || 'IPL 2027 Mini Auction'}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-floodlight-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-flare" />
                  Host: <strong className="text-floodlight">{hostParticipant?.display_name || 'Room Host'}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  Managers: <strong className="text-floodlight">{managerCount}/{MAX_MINI_AUCTION_MANAGERS}</strong>
                  <span>•</span>
                  Claimed: <strong className="text-floodlight">{claimedCount}/{OFFICIAL_IPL_FRANCHISES.length}</strong> ({availableCount} available)
                </span>
              </div>
              {isLobbyFull && (
                <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-lg bg-turf/15 border border-turf/35 text-[11px] font-bold text-turf">
                  <span>All 10 Franchises Occupied (10/10)</span>
                  {isConfigPending && (
                    <span className="text-amber-300 font-semibold">• Official 2027 config pending verification</span>
                  )}
                </div>
              )}
            </div>

            {/* Spectator Switcher */}
            <button
              type="button"
              onClick={() => onToggleSpectator(!isSpectator)}
              className={`px-3.5 py-1.5 rounded-pill text-xs font-bold border transition-colors flex items-center gap-1.5 shrink-0 ${
                isSpectator
                  ? 'bg-flare text-[#17130A] border-flare'
                  : 'bg-night-raised text-floodlight-muted hover:text-white border-night-border'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isSpectator ? 'Spectating' : 'Join as Spectator'}</span>
            </button>
          </div>

          {/* Selected Franchise Strip */}
          <div className="p-3.5 rounded-xl bg-night border border-night-border flex flex-wrap items-center justify-between gap-3">
            {isSpectator ? (
              <div className="text-xs text-floodlight-muted">
                Viewing room as <strong className="text-floodlight">Spectator</strong>. No franchise slot occupied.
              </div>
            ) : selectedFranchise ? (
              <div className="flex items-center gap-3">
                <FranchiseLogo
                  shortCode={selectedFranchise.short_code}
                  size={38}
                  color={selectedFranchise.color}
                />
                <div>
                  <div className="text-[10px] uppercase font-bold tracking-wider text-turf">
                    Selected Franchise
                  </div>
                  <div className="font-bold text-sm text-floodlight">
                    {selectedFranchise.name} ({selectedFranchise.short_code})
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Select one of the 10 official IPL franchises below to participate.</span>
              </div>
            )}

            <div className="text-[11px] font-semibold text-floodlight-muted">
              1 Manager Per Franchise
            </div>
          </div>
        </div>

        {/* Room Code & Invite Card */}
        <div className="lg:col-span-5 scoreboard-panel rounded-2xl border border-night-border p-5 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-floodlight-muted">
            Room Invitation Code
          </span>
          <div className="font-display text-4xl sm:text-5xl font-black text-flare tracking-[0.18em] my-1.5 select-all">
            {roomCode}
          </div>
          <p className="text-[11px] text-floodlight-muted mb-3">
            Share this code with up to {OFFICIAL_IPL_FRANCHISES.length} franchise managers
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 w-full">
            <button
              type="button"
              onClick={onCopyCode}
              className="flex items-center gap-1.5 px-4 py-2 rounded-pill bg-night-raised hover:bg-night-border border border-night-border text-floodlight text-xs font-bold transition-colors"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-turf" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={onShareWhatsApp}
              className="flex items-center gap-1.5 px-4 py-2 rounded-pill bg-[#25D366] hover:bg-[#20BA5A] text-white text-xs font-bold transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share WhatsApp</span>
            </button>
          </div>
        </div>
      </div>

      {/* Franchise Selection Matrix */}
      <IplFranchiseSelector
        participants={participants}
        currentUserId={currentUserId}
        isSpectator={isSpectator}
        onSelectFranchise={onSelectFranchise}
      />

      {/* Franchise retention roster, purse accounting, and remaining slots */}
      <div
        data-testid="mini-auction-roster-preview"
        className="rounded-2xl border border-sky-400/25 bg-[#0D1117] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Franchise Roster &amp; Purse Preview
              {selectedFranchise ? ` — ${selectedFranchise.short_code}` : ''}
            </h3>
            <p className="text-[11px] text-floodlight-muted mt-0.5">
              {franchisePreview
                ? `Official retained roster · ${franchisePreview.occupiedSquadSlots ?? 0}/${miniAuctionState?.rules.maxSquadSize ?? '—'} squad places`
                : 'Select a franchise to view its verified 2027 retained roster and auction allocation.'}
            </p>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${
            franchisePreview?.configStatus === 'VERIFIED_OFFICIAL'
              ? 'bg-turf/10 border-turf/30 text-turf'
              : 'bg-amber-500/10 border-amber-400/30 text-amber-300'
          }`}>
            {franchisePreview?.configStatus === 'VERIFIED_OFFICIAL' ? 'Verified Source' : 'Verification Pending'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="rounded-xl bg-night border border-sky-400/20 p-4 space-y-2 lg:col-span-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-floodlight-muted">
              <span className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-sky-400" />
                Retained Players ({franchisePreview?.retainedPlayers.length ?? 0})
              </span>
              <span className="text-[10px] text-floodlight-subtle">Retention salaries shown</span>
            </div>
            {franchisePreview ? (
              <div className="max-h-56 overflow-y-auto divide-y divide-night-border">
                {franchisePreview.retainedPlayers.map(retained => (
                  <div key={retained.player_id} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-floodlight truncate">{retained.player.name}</div>
                      <div className="text-[10px] text-floodlight-muted">
                        {retained.is_overseas ? 'Overseas' : 'Domestic'}
                        {retained.retention_category === 'TRADED_IN' ? ' · Traded' : ' · Retained'}
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-sky-300 tabular-nums">
                      {retained.retention_price == null ? 'Pending' : formatCurrency(retained.retention_price)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-5 text-center text-xs text-floodlight-subtle">
                {selectedFranchise ? 'Verified roster data is pending for this franchise.' : 'No franchise selected.'}
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-night border border-night-border p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-floodlight-muted flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-flare" />
                Purse Accounting
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-floodlight-muted">Retention spend</span>
                <strong className="text-floodlight tabular-nums">
                  {franchisePreview?.retentionExpenditure === null || !franchisePreview
                    ? 'Pending'
                    : formatCurrency(franchisePreview.retentionExpenditure)}
                </strong>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-floodlight-muted">Official adjustment</span>
                <strong className="text-floodlight tabular-nums">
                  {franchisePreview?.retentionAdjustmentInr === null || !franchisePreview
                    ? 'Pending'
                    : formatCurrency(franchisePreview.retentionAdjustmentInr ?? 0)}
                </strong>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-floodlight-muted">Remaining purse</span>
                <strong className="text-turf tabular-nums">
                  {franchisePreview?.remainingPurse === null || !franchisePreview
                    ? 'Pending'
                    : formatCurrency(franchisePreview.remainingPurse)}
                </strong>
              </div>
              <p className="text-[10px] text-floodlight-subtle">
                Initial purse minus player salaries and official retention adjustment.
              </p>
            </div>

            <div className="rounded-xl bg-night border border-night-border p-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-floodlight-muted flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-turf" />
                Auction Slots
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-floodlight-muted">Open squad slots</span>
                <strong className="text-turf tabular-nums">
                  {franchisePreview?.availableSquadSlots ?? 'Pending'}
                </strong>
              </div>
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-floodlight-muted">Overseas slots</span>
                <strong className="text-floodlight tabular-nums">
                  {franchisePreview?.availableOverseasSlots ?? 'Pending'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Room Participants + Host Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Participants List */}
        <div className={`${isHost ? 'lg:col-span-7' : 'lg:col-span-12'} bg-night rounded-2xl border border-night-border p-4 sm:p-5`}>
          <h2 className="text-xs font-bold uppercase tracking-wider text-floodlight-muted mb-3 flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            Managers in Room ({managerCount}/{MAX_MINI_AUCTION_MANAGERS})
            {spectatorCount > 0 && (
              <span className="ml-1 text-[10px] font-semibold text-floodlight-subtle">
                • {spectatorCount} Spectator{spectatorCount > 1 ? 's' : ''}
              </span>
            )}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {participants.map(p => (
              <div
                key={p.id}
                className="p-2.5 rounded-xl bg-night-raised border border-night-border flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {p.franchise ? (
                    <FranchiseLogo shortCode={p.franchise.short_code} size={24} color={p.franchise.color} />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-floodlight-subtle shrink-0" />
                  )}
                  <span className="font-bold text-floodlight truncate">{p.display_name}</span>
                  {p.id === currentUserId && (
                    <span className="text-[10px] bg-turf/20 text-turf px-1.5 rounded font-bold shrink-0">
                      YOU
                    </span>
                  )}
                  {p.is_host && (
                    <span className="text-[10px] bg-flare/20 text-flare px-1.5 rounded font-bold flex items-center gap-0.5 shrink-0">
                      <Crown className="w-3 h-3" /> HOST
                    </span>
                  )}
                </div>

                <span className="text-[11px] font-bold truncate shrink-0">
                  {p.franchise ? (
                    <span style={{ color: p.franchise.color }}>{p.franchise.short_code}</span>
                  ) : p.is_spectator ? (
                    <span className="text-floodlight-subtle">Spectator</span>
                  ) : (
                    <span className="text-amber-300">Picking...</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Host Timing & Order Controls */}
        {isHost && (
          <div className="lg:col-span-5 bg-night rounded-2xl border border-night-border p-4 sm:p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-floodlight-muted flex items-center gap-2">
              <Settings className="w-4 h-4 text-flare" />
              Host Session Controls
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-floodlight-muted font-semibold mb-1">
                  Bid Timer
                </label>
                <select
                  value={settings.timer_seconds}
                  onChange={e => onUpdateSettings({ timer_seconds: Number(e.target.value) })}
                  className="w-full bg-night-raised border border-night-border rounded-lg p-2 text-floodlight font-semibold"
                >
                  <option value={10}>10s (Blitz)</option>
                  <option value={15}>15s (Standard)</option>
                  <option value={20}>20s (Extended)</option>
                  <option value={30}>30s (Broadcasting)</option>
                </select>
              </div>

              <div>
                <label className="block text-floodlight-muted font-semibold mb-1">
                  Player Order
                </label>
                <select
                  value={settings.order_type}
                  onChange={e => onUpdateSettings({ order_type: e.target.value as any })}
                  className="w-full bg-night-raised border border-night-border rounded-lg p-2 text-floodlight font-semibold"
                >
                  <option value="auction_list">Official PDF Sequence (1–282)</option>
                  <option value="role">By Role (BAT, BOWL, AR, WK)</option>
                  <option value="random">Random (Surprise)</option>
                  <option value="base_price">By Base Price (High to Low)</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-night-border text-center">
              {!canStart && startValidationMessage && (
                <p className="text-xs text-hammer font-semibold mb-2">
                  {startValidationMessage}
                </p>
              )}
              <button
                type="button"
                disabled={!canStart}
                onClick={onStartAuction}
                className="w-full py-3 rounded-pill bg-sky-500 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-[#07111A] font-display text-xl font-black tracking-wide transition-colors"
              >
                START MINI AUCTION
              </button>
            </div>
          </div>
        )}
      </div>

      {!isHost && (
        <div className="text-center pt-1">
          <div className="px-5 py-3 rounded-xl bg-night-raised border border-night-border inline-block text-xs text-floodlight-muted">
            Waiting for <strong className="text-floodlight">{hostParticipant?.display_name || 'the host'}</strong> to start the IPL 2027 Mini Auction...
          </div>
        </div>
      )}
    </div>
  );
};
