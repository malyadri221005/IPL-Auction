'use client';

import React, { useMemo, useState } from 'react';
import { OrderType, Participant, Player, Round2SelectionSummary } from '@/shared/types';
import { formatCurrency, formatRoleName } from '@/shared/constants';
import { FranchiseLogo } from './FranchiseLogo';
import { PlayerPortrait } from './PlayerPortrait';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Info,
  Lock,
  Play,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';

interface Round2SelectionBoardProps {
  summary: Round2SelectionSummary;
  currentUser: Participant | null;
  currentUserId: string;
  isHost: boolean;
  isSpectator: boolean;
  defaultOrderType?: OrderType;
  onUpdateSelection: (playerIds: string[]) => void;
  onConfirmSelection: (playerIds?: string[]) => void;
  onStartRound2: (orderType: OrderType) => void;
  onProceedToEvaluation: () => void;
  onOpenDossier?: (player: Player) => void;
}

type RoleFilter = 'ALL' | 'BAT' | 'BOWL' | 'AR' | 'WK';
type PlayerSort = 'list' | 'base_desc' | 'base_asc' | 'name';

function matchesRoleFilter(player: Player, filter: RoleFilter): boolean {
  if (filter === 'ALL') return true;
  const r = (player.role || '').toUpperCase();
  if (filter === 'BAT') return r === 'BAT' || r.includes('BATTER');
  if (filter === 'BOWL') return r === 'BOWL' || r.includes('BOWLER');
  if (filter === 'AR') return r === 'AR' || r.includes('ALL');
  if (filter === 'WK') return r === 'WK' || r.includes('WICKET') || r.includes('KEEPER');
  return true;
}

export const Round2SelectionBoard: React.FC<Round2SelectionBoardProps> = ({
  summary,
  currentUser,
  currentUserId,
  isHost,
  isSpectator,
  defaultOrderType = 'auction_list',
  onUpdateSelection,
  onConfirmSelection,
  onStartRound2,
  onProceedToEvaluation,
  onOpenDossier,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [playerSort, setPlayerSort] = useState<PlayerSort>('list');
  const [auctionOrder, setAuctionOrder] = useState<OrderType>(defaultOrderType);

  const myFranchiseId = currentUser?.franchise?.id?.toLowerCase() || '';
  const mySelection = useMemo(
    () =>
      summary.selections.find(
        s => s.participant_id === currentUserId || (myFranchiseId && s.franchise_id === myFranchiseId)
      ) || null,
    [summary.selections, currentUserId, myFranchiseId]
  );

  const isParticipatingFranchise = Boolean(mySelection && !isSpectator);
  const isConfirmed = Boolean(mySelection?.is_confirmed);
  const selectedIds = useMemo(
    () => mySelection?.selected_player_ids || [],
    [mySelection?.selected_player_ids]
  );
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = summary.eligible_unsold_players.filter(player => {
      if (!matchesRoleFilter(player, roleFilter)) return false;
      if (!q) return true;
      return (
        player.name.toLowerCase().includes(q) ||
        (player.country || '').toLowerCase().includes(q) ||
        (player.role || '').toLowerCase().includes(q)
      );
    });

    if (playerSort === 'base_desc') {
      return [...list].sort((a, b) => b.base_price - a.base_price);
    }
    if (playerSort === 'base_asc') {
      return [...list].sort((a, b) => a.base_price - b.base_price);
    }
    if (playerSort === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [summary.eligible_unsold_players, searchQuery, roleFilter, playerSort]);

  const handleTogglePlayer = (playerId: string) => {
    if (!isParticipatingFranchise || isConfirmed) return;
    const nextIds = selectedIdSet.has(playerId)
      ? selectedIds.filter(id => id !== playerId)
      : [...selectedIds, playerId];
    onUpdateSelection(nextIds);
  };

  const handleClearSelection = () => {
    if (!isParticipatingFranchise || isConfirmed) return;
    onUpdateSelection([]);
  };

  const handleSelectAllFiltered = () => {
    if (!isParticipatingFranchise || isConfirmed) return;
    const merged = new Set(selectedIds);
    for (const p of filteredPlayers) {
      merged.add(p.id);
    }
    onUpdateSelection(Array.from(merged));
  };

  const handleConfirm = () => {
    if (!isParticipatingFranchise || isConfirmed) return;
    onConfirmSelection(selectedIds);
  };

  return (
    <div
      data-testid="round2-selection-board"
      className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      {/* Header Banner */}
      <div className="scoreboard-panel rounded-2xl border border-sky-400/25 p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[11px] font-black uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Stage 2 · Round 2 Franchise Player Selection</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-black text-floodlight tracking-tight">
            NOMINATE ROUND 2 ACCELERATED POOL
          </h1>
          <p className="text-xs text-floodlight-muted max-w-2xl leading-relaxed">
            Review Round 1 unsold players at their original registered base prices. Select any players you wish to bring back for Round 2 (or select 0 players), then confirm to lock your franchise&apos;s nomination.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-night border border-night-border text-xs">
            <div className="text-[10px] uppercase font-bold text-floodlight-muted">Eligible Unsold</div>
            <div className="font-display text-xl font-black text-flare tabular-nums">
              {summary.eligible_unsold_players.length}
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-night border border-night-border text-xs">
            <div className="text-[10px] uppercase font-bold text-floodlight-muted">Franchises Confirmed</div>
            <div className="font-display text-xl font-black text-turf tabular-nums">
              {summary.confirmed_count}/{summary.total_participating_franchises}
            </div>
          </div>
        </div>
      </div>

      {/* Host Confirmation Dashboard */}
      {isHost && (
        <div
          data-testid="host-confirmation-dashboard"
          className="scoreboard-panel rounded-2xl border border-flare/35 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-night-border">
            <div>
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-flare">
                <Crown className="w-4 h-4" />
                <span>Host Confirmation Dashboard</span>
              </div>
              <p className="text-xs text-floodlight-muted mt-0.5">
                Round 2 cannot start until every participating franchise confirms its selection (including 0-player confirmations).
              </p>
            </div>

            {summary.pending_count > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-bold">
                <Clock className="w-3.5 h-3.5" />
                <span>Pending: {summary.pending_franchises.map(f => f.franchise_short_code).join(', ')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-turf/15 border border-turf/35 text-turf text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>All {summary.total_participating_franchises} Franchises Confirmed</span>
              </span>
            )}
          </div>

          {/* Aggregate KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-night border border-night-border p-3">
              <div className="text-[10px] font-bold uppercase text-floodlight-muted">Confirmed</div>
              <div className="font-display text-2xl font-black text-turf tabular-nums">
                {summary.confirmed_count} / {summary.total_participating_franchises}
              </div>
            </div>
            <div className="rounded-xl bg-night border border-night-border p-3">
              <div className="text-[10px] font-bold uppercase text-floodlight-muted">Pending Confirmation</div>
              <div className="font-display text-2xl font-black text-amber-300 tabular-nums">
                {summary.pending_count}
              </div>
            </div>
            <div className="rounded-xl bg-night border border-night-border p-3">
              <div className="text-[10px] font-bold uppercase text-floodlight-muted">Total Nominations</div>
              <div className="font-display text-2xl font-black text-floodlight tabular-nums">
                {summary.total_nominations}
              </div>
            </div>
            <div className="rounded-xl bg-night border border-night-border p-3">
              <div className="text-[10px] font-bold uppercase text-floodlight-muted">Unique Players Selected</div>
              <div className="font-display text-2xl font-black text-sky-300 tabular-nums">
                {summary.total_unique_players}
              </div>
            </div>
          </div>

          {/* Per-Franchise Status Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {summary.selections.map(entry => (
              <div
                key={entry.franchise_id}
                data-testid={`host-franchise-status-${entry.franchise_short_code}`}
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  entry.is_confirmed
                    ? 'bg-turf/10 border-turf/35'
                    : 'bg-night-raised border-night-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FranchiseLogo
                      shortCode={entry.franchise_short_code}
                      size={24}
                      color={entry.franchise_color}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-floodlight truncate">{entry.franchise_name}</div>
                      <div className="text-[10px] text-floodlight-muted truncate">{entry.manager_name}</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-night-border/70">
                  <span className="text-[11px] text-floodlight-muted tabular-nums">
                    Selected: <strong className="text-floodlight">{entry.selected_count}</strong>
                  </span>
                  {entry.is_confirmed ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-turf/20 text-turf text-[10px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" />
                      CONFIRMED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-black uppercase">
                      <Clock className="w-3 h-3" />
                      PENDING
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Host Action Bar */}
          {summary.all_zero_selected ? (
            <div className="rounded-xl bg-sky-500/10 border border-sky-400/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertCircle className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-sky-200">
                    All participating franchises confirmed 0 players for Round 2.
                  </div>
                  <div className="text-floodlight-muted">
                    No accelerated auction is needed. Proceed directly to Final Evaluation.
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="proceed-final-evaluation-btn"
                onClick={onProceedToEvaluation}
                className="px-5 py-2.5 rounded-pill bg-sky-500 hover:bg-sky-400 text-[#07111A] font-display text-sm font-black flex items-center justify-center gap-2 shrink-0"
              >
                <span>Proceed to Final Evaluation</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-night border border-night-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-bold text-floodlight-muted">Round 2 Order:</span>
                <select
                  aria-label="Round 2 Auction Order"
                  value={auctionOrder}
                  onChange={e => setAuctionOrder(e.target.value as OrderType)}
                  className="bg-night-raised border border-night-border rounded-lg px-3 py-1.5 text-xs font-bold text-floodlight outline-none focus:border-sky-400"
                >
                  <option value="auction_list">Official List Sequence</option>
                  <option value="base_price">Highest Base Price First</option>
                  <option value="role">Group by Role (BAT, BOWL, AR, WK)</option>
                  <option value="random">Randomized Order</option>
                </select>
                {!summary.all_confirmed && (
                  <span className="text-[11px] text-amber-300 font-semibold">
                    Waiting for {summary.pending_count} franchise{summary.pending_count === 1 ? '' : 's'} to confirm...
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="start-round2-btn"
                disabled={!summary.can_start_round2}
                onClick={() => onStartRound2(auctionOrder)}
                className="px-6 py-2.5 rounded-pill bg-flare hover:bg-flare-hover disabled:opacity-40 disabled:cursor-not-allowed text-[#17130A] font-display text-base font-black shadow-flare flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  START ROUND 2 ({summary.total_unique_players} UNIQUE PLAYER{summary.total_unique_players === 1 ? '' : 'S'})
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Participating Franchise Selection Bar */}
      {isParticipatingFranchise && mySelection && (
        <div
          data-testid="franchise-selection-bar"
          className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            isConfirmed
              ? 'bg-turf/10 border-turf/40'
              : 'bg-night border-sky-400/30'
          }`}
        >
          <div className="flex items-center gap-3">
            <FranchiseLogo
              shortCode={mySelection.franchise_short_code}
              size={38}
              color={mySelection.franchise_color}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm text-floodlight">
                  {mySelection.franchise_name} ({mySelection.franchise_short_code})
                </span>
                {isConfirmed ? (
                  <span
                    data-testid="my-selection-confirmed-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-turf/20 border border-turf/40 text-turf text-[10px] font-black uppercase tracking-wider"
                  >
                    <Lock className="w-3 h-3" />
                    CONFIRMED &amp; LOCKED
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                    DRAFTING SELECTION
                  </span>
                )}
              </div>
              <div className="text-xs text-floodlight-muted mt-0.5">
                Selected Players:{' '}
                <strong data-testid="my-selected-count" className="text-flare tabular-nums">
                  {mySelection.selected_count}
                </strong>{' '}
                {isConfirmed
                  ? '— Your Round 2 selection is locked and saved.'
                  : '— Add or remove players below, or confirm 0 players if you need none.'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isConfirmed && (
              <>
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  disabled={filteredPlayers.length === 0}
                  className="px-3 py-1.5 rounded-pill bg-night-raised hover:bg-night-border border border-night-border text-xs font-bold text-floodlight disabled:opacity-40"
                >
                  Select Filtered ({filteredPlayers.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  disabled={selectedIds.length === 0}
                  className="px-3 py-1.5 rounded-pill bg-night-raised hover:bg-night-border border border-night-border text-xs font-bold text-floodlight-muted disabled:opacity-40"
                >
                  Clear (0)
                </button>
                <button
                  type="button"
                  data-testid="confirm-round2-selection-btn"
                  onClick={handleConfirm}
                  className="px-5 py-2 rounded-pill bg-turf hover:bg-turf/90 text-white font-bold text-xs shadow-turf flex items-center gap-1.5 transition-transform active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {selectedIds.length === 0
                      ? 'Confirm 0 Players (Skip)'
                      : `Confirm Selection (${selectedIds.length})`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Non-host Confirmation Progress Summary (visible to all managers & spectators) */}
      {!isHost && (
        <div className="rounded-xl bg-night border border-night-border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-floodlight-muted">
            <Users className="w-4 h-4 text-sky-400" />
            <span>
              Franchise Confirmations:{' '}
              <strong className="text-floodlight">
                {summary.confirmed_count}/{summary.total_participating_franchises}
              </strong>
              {summary.pending_count > 0
                ? ` · Pending: ${summary.pending_franchises.map(f => f.franchise_short_code).join(', ')}`
                : ' · All franchises confirmed! Waiting for host to proceed.'}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-floodlight-muted">
            <span>Total Nominations: <strong className="text-floodlight">{summary.total_nominations}</strong></span>
            <span>Unique Selected: <strong className="text-sky-300">{summary.total_unique_players}</strong></span>
          </div>
        </div>
      )}

      {/* Search, Filter & Sort Controls */}
      <div className="bg-night rounded-2xl border border-night-border p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'BAT', 'BOWL', 'AR', 'WK'] as const).map(rf => (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`px-3 py-1 rounded-pill text-xs font-bold border transition-colors ${
                  roleFilter === rf
                    ? 'bg-sky-500 text-[#07111A] border-sky-400'
                    : 'bg-night-raised text-floodlight-muted hover:text-white border-night-border'
                }`}
              >
                {rf === 'ALL' ? 'All Roles' : formatRoleName(rf)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-floodlight-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search unsold player, country..."
                className="w-full bg-night-raised border border-night-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-floodlight focus:border-sky-400 focus:outline-none"
              />
            </div>

            <select
              aria-label="Sort unsold players"
              value={playerSort}
              onChange={e => setPlayerSort(e.target.value as PlayerSort)}
              className="bg-night-raised border border-night-border rounded-lg px-3 py-1.5 text-xs font-semibold text-floodlight outline-none"
            >
              <option value="list">Round 1 Unsold Order</option>
              <option value="base_desc">Base Price: High to Low</option>
              <option value="base_asc">Base Price: Low to High</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Unsold Players Grid */}
        {filteredPlayers.length === 0 ? (
          <div className="py-10 text-center text-xs text-floodlight-muted">
            No eligible unsold players match the current search or filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[520px] overflow-y-auto pr-1">
            {filteredPlayers.map(player => {
              const isSelected = selectedIdSet.has(player.id);
              const canToggle = isParticipatingFranchise && !isConfirmed;

              return (
                <div
                  key={player.id}
                  data-testid={`unsold-player-card-${player.id}`}
                  onClick={canToggle ? () => handleTogglePlayer(player.id) : undefined}
                  className={`p-3 rounded-xl border transition-all flex items-center gap-3 ${
                    canToggle ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/15 shadow-sm'
                      : 'border-night-border bg-night-raised/60 hover:border-night-border/90'
                  }`}
                >
                  <div className="w-11 h-14 rounded-lg overflow-hidden shrink-0">
                    <PlayerPortrait player={player} aspectRatio="4/5" variant="compact" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-xs text-floodlight truncate">{player.name}</div>
                    <div className="text-[11px] text-floodlight-muted truncate">
                      {formatRoleName(player.role)} · {player.country}
                    </div>
                    <div className="text-[11px] font-bold text-flare mt-0.5 tabular-nums">
                      Base: {formatCurrency(player.base_price)}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {isParticipatingFranchise && (
                      <button
                        type="button"
                        disabled={!canToggle}
                        onClick={e => {
                          e.stopPropagation();
                          handleTogglePlayer(player.id);
                        }}
                        className={`px-2.5 py-1 rounded-pill text-[10px] font-black uppercase border transition-colors ${
                          isSelected
                            ? 'bg-sky-500 border-sky-400 text-[#07111A]'
                            : 'bg-night border-night-border text-floodlight-muted hover:text-white'
                        } disabled:opacity-60 disabled:cursor-not-allowed`}
                      >
                        {isSelected ? 'Selected' : 'Add'}
                      </button>
                    )}

                    {onOpenDossier && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          onOpenDossier(player);
                        }}
                        className="text-[10px] text-sky-300 hover:underline font-semibold inline-flex items-center gap-0.5"
                      >
                        <Info className="w-3 h-3" />
                        <span>Stats</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
