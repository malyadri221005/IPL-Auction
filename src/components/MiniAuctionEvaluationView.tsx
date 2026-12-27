'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MiniAuctionFinalEvaluation,
  MiniFranchiseFinalSummary,
  MiniSquadComplianceStatus,
} from '@/shared/ipl-2027-mini-evaluation';
import { formatCurrency } from '@/shared/constants';
import { FranchiseLogo } from '@/components/FranchiseLogo';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  ChevronRight,
  Clock,
  Gavel,
  Home,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';

interface MiniAuctionEvaluationViewProps {
  evaluation: MiniAuctionFinalEvaluation;
  currentUserId?: string | null;
  isHost?: boolean;
  copiedLink?: boolean;
  onShare?: () => void;
  onPlayAgain?: () => void;
  onProceedToNextStage?: () => void;
  nextStageTitle?: string;
}

type ComparisonSortKey =
  | 'auction_desc'
  | 'purse_desc'
  | 'squad_desc'
  | 'retained_desc'
  | 'purchased_desc';

type MiniSectionTab = 'overview' | 'comparison' | 'history' | 'unsold' | 'validation';

function formatInrOrPending(amount: number | null | undefined, pendingLabel = 'Pending Official'): string {
  if (amount === null || amount === undefined) return pendingLabel;
  return formatCurrency(amount);
}

function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || ms < 0) return 'Not recorded';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) return `${hrs}h ${mins % 60}m`;
  return `${mins}m ${secs}s`;
}

function ComplianceBadge({ status }: { status: MiniSquadComplianceStatus }) {
  if (status === 'VALID') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-turf/15 border border-turf/40 text-turf text-[10px] font-bold uppercase tracking-wider">
        <CheckCircle2 className="w-3 h-3" />
        Valid
      </span>
    );
  }
  if (status === 'INVALID') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-hammer/15 border border-hammer/40 text-hammer text-[10px] font-bold uppercase tracking-wider">
        <AlertTriangle className="w-3 h-3" />
        Invalid
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
      <Clock className="w-3 h-3" />
      Pending
    </span>
  );
}

export const MiniAuctionEvaluationView: React.FC<MiniAuctionEvaluationViewProps> = ({
  evaluation,
  currentUserId,
  isHost = false,
  copiedLink = false,
  onShare,
  onPlayAgain,
  onProceedToNextStage,
  nextStageTitle,
}) => {
  const defaultSelectedFranchiseId = useMemo(() => {
    const mine = currentUserId
      ? evaluation.franchises.find(f => f.managerId === currentUserId)
      : null;
    const firstActive = evaluation.franchises.find(f => f.hasActiveManager || f.totalSquadSize > 0);
    return mine?.franchiseId || firstActive?.franchiseId || evaluation.franchises[0]?.franchiseId || 'csk';
  }, [evaluation.franchises, currentUserId]);

  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string>(defaultSelectedFranchiseId);
  const [activeTab, setActiveTab] = useState<MiniSectionTab>('overview');
  const [sortKey, setSortKey] = useState<ComparisonSortKey>('auction_desc');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'SOLD' | 'UNSOLD'>('ALL');
  const [historySearch, setHistorySearch] = useState<string>('');

  const selectedFranchise: MiniFranchiseFinalSummary | null = useMemo(
    () =>
      evaluation.franchises.find(f => f.franchiseId === selectedFranchiseId) ||
      evaluation.franchises[0] ||
      null,
    [evaluation.franchises, selectedFranchiseId]
  );

  const sortedFranchises = useMemo(() => {
    const copy = [...evaluation.franchises];
    copy.sort((a, b) => {
      if (sortKey === 'auction_desc') {
        return b.auctionExpenditureInr - a.auctionExpenditureInr || b.totalSquadSize - a.totalSquadSize;
      }
      if (sortKey === 'purse_desc') {
        return (b.remainingPurseInr ?? -1) - (a.remainingPurseInr ?? -1);
      }
      if (sortKey === 'squad_desc') {
        return b.totalSquadSize - a.totalSquadSize || b.purchasedCount - a.purchasedCount;
      }
      if (sortKey === 'retained_desc') {
        return b.retainedCount - a.retainedCount || b.totalSquadSize - a.totalSquadSize;
      }
      return b.purchasedCount - a.purchasedCount || b.auctionExpenditureInr - a.auctionExpenditureInr;
    });
    return copy;
  }, [evaluation.franchises, sortKey]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return evaluation.auctionHistory.filter(entry => {
      if (historyFilter !== 'ALL' && entry.status !== historyFilter) return false;
      if (!q) return true;
      return (
        entry.playerName.toLowerCase().includes(q) ||
        (entry.franchiseShortCode && entry.franchiseShortCode.toLowerCase().includes(q)) ||
        (entry.winningManagerName && entry.winningManagerName.toLowerCase().includes(q)) ||
        (entry.auctionSet && entry.auctionSet.toLowerCase().includes(q))
      );
    });
  }, [evaluation.auctionHistory, historyFilter, historySearch]);

  return (
    <div
      data-testid="mini-auction-final-evaluation"
      className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-6"
    >
      {/* SECTION A – AUCTION OVERVIEW */}
      <div className="scoreboard-panel rounded-2xl border border-sky-400/25 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[11px] font-black uppercase tracking-wider">
                IPL 2027 Mini Auction • {evaluation.status === 'completed' ? 'Completed' : 'Evaluation'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-night-raised border border-night-border text-[11px] font-mono text-floodlight-muted">
                Room {evaluation.roomCode}
              </span>
              <ComplianceBadge status={evaluation.globalValidation.overallStatus} />
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-black text-floodlight tracking-tight">
              {evaluation.roomName || 'IPL 2027 MINI AUCTION'} — FINAL EVALUATION
            </h1>
            <p className="text-xs text-floodlight-muted">
              Authoritative 10-franchise summary separating verified/test retentions from live auction purchases.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isHost && onProceedToNextStage && (
              <button
                type="button"
                onClick={onProceedToNextStage}
                className="px-4 py-2 rounded-pill bg-flare hover:bg-flare-hover text-[#17130A] font-bold text-xs flex items-center gap-1.5"
              >
                <span>{nextStageTitle || 'Complete Mini Auction'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                className="flex items-center gap-1.5 px-4 py-2 rounded-pill bg-night-raised hover:bg-night-border border border-night-border text-floodlight text-xs font-bold"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedLink ? 'Link Copied!' : 'Share Results'}</span>
              </button>
            )}
            {onPlayAgain && (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex items-center gap-1.5 px-4 py-2 rounded-pill bg-night-raised hover:bg-night-border border border-night-border text-floodlight text-xs font-bold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Play Again</span>
              </button>
            )}
            <Link
              href="/"
              className="flex items-center gap-1.5 px-4 py-2 rounded-pill bg-night-raised hover:bg-night-border border border-night-border text-floodlight text-xs font-bold"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
          </div>
        </div>

        {/* Overview KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl bg-night border border-night-border p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-floodlight-muted">Franchises</div>
            <div className="font-display text-2xl font-black text-floodlight mt-0.5">
              {evaluation.totalFranchises}
            </div>
            <div className="text-[11px] text-floodlight-subtle">{evaluation.activeManagersCount} active managers</div>
          </div>

          <div className="rounded-xl bg-night border border-night-border p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-floodlight-muted">Players Sold</div>
            <div className="font-display text-2xl font-black text-turf mt-0.5">
              {evaluation.totalPlayersSold}
            </div>
            <div className="text-[11px] text-floodlight-subtle">Auction signings</div>
          </div>

          <div className="rounded-xl bg-night border border-night-border p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-floodlight-muted">Players Unsold</div>
            <div className="font-display text-2xl font-black text-amber-300 mt-0.5">
              {evaluation.totalPlayersUnsold}
            </div>
            <div className="text-[11px] text-floodlight-subtle">Final unsold pool</div>
          </div>

          <div className="rounded-xl bg-night border border-night-border p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-floodlight-muted">Retained Players</div>
            <div className="font-display text-2xl font-black text-sky-300 mt-0.5">
              {evaluation.totalRetainedPlayers}
            </div>
            <div className="text-[11px] text-floodlight-subtle">Separate from purchases</div>
          </div>

          <div className="rounded-xl bg-night border border-night-border p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-floodlight-muted">Auction Spend</div>
            <div className="font-display text-2xl font-black text-flare mt-0.5">
              {formatCurrency(evaluation.totalAuctionExpenditureInr)}
            </div>
            <div className="text-[11px] text-floodlight-subtle">Live bidding turnover</div>
          </div>

          <div className="rounded-xl bg-night border border-night-border p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-floodlight-muted">Duration</div>
            <div className="font-display text-2xl font-black text-floodlight mt-0.5">
              {formatDurationMs(evaluation.durationMs)}
            </div>
            <div className="text-[11px] text-floodlight-subtle">
              {evaluation.configOrigin === 'VERIFIED_OFFICIAL' ? 'Verified rules' : evaluation.configOrigin === 'TEST_ONLY' ? 'Test fixture' : 'Official pending'}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-night-border scrollbar-none">
        {(
          [
            { id: 'overview', label: '10 Franchises & Squads' },
            { id: 'comparison', label: 'Franchise Comparison' },
            { id: 'history', label: `Auction History (${evaluation.auctionHistory.length})` },
            { id: 'unsold', label: `Unsold Players (${evaluation.unsoldPlayers.length})` },
            { id: 'validation', label: 'Final Validation' },
          ] as const
        ).map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-pill text-xs font-bold flex-shrink-0 transition-colors ${
              activeTab === tab.id
                ? 'bg-sky-500 text-[#07111A]'
                : 'bg-night-raised text-floodlight-muted hover:text-floodlight border border-night-border'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SECTION B (10 FRANCHISE CARDS) + SECTION C (DETAILED SQUAD) */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Section B: All 10 Franchise Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-floodlight-muted">
                All 10 Official IPL Franchises (Click Card to Inspect Squad)
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {evaluation.franchises.map(f => {
                const isSelected = selectedFranchise?.franchiseId === f.franchiseId;
                return (
                  <button
                    key={f.franchiseId}
                    type="button"
                    data-franchise-card={f.shortCode}
                    onClick={() => setSelectedFranchiseId(f.franchiseId)}
                    style={{
                      borderColor: isSelected ? f.color : undefined,
                    }}
                    className={`rounded-xl border p-3.5 text-left transition-all flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#171920] ring-2 ring-sky-400/50 border-sky-400'
                        : 'bg-night-raised border-night-border hover:bg-[#1C1F26]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <FranchiseLogo shortCode={f.shortCode} size={36} color={f.color} />
                      <ComplianceBadge status={f.complianceStatus} />
                    </div>

                    <div>
                      <div className="font-display text-lg font-black text-floodlight leading-tight">
                        {f.shortCode}
                      </div>
                      <div className="text-[11px] font-semibold text-floodlight-muted line-clamp-1">
                        {f.franchiseName}
                      </div>
                      <div className="text-[10px] text-floodlight-subtle mt-0.5 truncate">
                        Manager: <strong className="text-floodlight-muted">{f.managerName || 'Unassigned'}</strong>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-night-border space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-floodlight-muted">Squad</span>
                        <span className="font-bold text-floodlight tabular-nums">
                          {f.totalSquadSize} ({f.retainedCount}R + {f.purchasedCount}B)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-floodlight-muted">Auction Spend</span>
                        <span className="font-bold text-flare tabular-nums">
                          {formatCurrency(f.auctionExpenditureInr)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-floodlight-muted">Remaining</span>
                        <span className="font-bold text-turf tabular-nums">
                          {formatInrOrPending(f.remainingPurseInr, 'Pending')}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section C: Detailed Squad for Selected Franchise */}
          {selectedFranchise && (
            <div
              data-testid="mini-franchise-detail"
              className="scoreboard-panel rounded-2xl border border-night-border p-5 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-night-border">
                <div className="flex items-center gap-3">
                  <FranchiseLogo
                    shortCode={selectedFranchise.shortCode}
                    size={48}
                    color={selectedFranchise.color}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-black text-floodlight">
                        {selectedFranchise.franchiseName} ({selectedFranchise.shortCode})
                      </h2>
                      <ComplianceBadge status={selectedFranchise.complianceStatus} />
                    </div>
                    <p className="text-xs text-floodlight-muted">
                      Manager: <strong className="text-floodlight">{selectedFranchise.managerName || 'Unassigned'}</strong>
                      {' · '}Total Squad: <strong className="text-floodlight">{selectedFranchise.totalSquadSize}</strong>
                      {selectedFranchise.availableSquadSlots !== null && (
                        <> ({selectedFranchise.availableSquadSlots} open slots)</>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Purse Accounting & Player Composition Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Purse Accounting */}
                <div className="rounded-xl bg-night border border-night-border p-4 space-y-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-floodlight-muted flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-flare" />
                    Purse Accounting
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Initial Purse</div>
                      <div className="font-bold text-floodlight mt-0.5 tabular-nums">
                        {formatInrOrPending(selectedFranchise.initialPurseInr)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Retention Spend</div>
                      <div className="font-bold text-sky-300 mt-0.5 tabular-nums">
                        {formatInrOrPending(selectedFranchise.retentionExpenditureInr)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Retention Adjustment</div>
                      <div className="font-bold text-sky-300 mt-0.5 tabular-nums">
                        {formatInrOrPending(selectedFranchise.retentionAdjustmentInr)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Auction Spend</div>
                      <div className="font-bold text-flare mt-0.5 tabular-nums">
                        {formatCurrency(selectedFranchise.auctionExpenditureInr)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Total Expenditure</div>
                      <div className="font-bold text-floodlight mt-0.5 tabular-nums">
                        {formatInrOrPending(selectedFranchise.totalExpenditureInr)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border sm:col-span-2">
                      <div className="text-[10px] text-floodlight-muted uppercase">Remaining Auction Purse</div>
                      <div className="font-bold text-turf mt-0.5 tabular-nums">
                        {formatInrOrPending(selectedFranchise.remainingPurseInr)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Squad Composition Analysis */}
                <div className="rounded-xl bg-night border border-night-border p-4 space-y-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-floodlight-muted flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-sky-400" />
                    Squad Composition
                  </h3>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Indian</div>
                      <div className="font-bold text-floodlight mt-0.5">{selectedFranchise.composition.indianPlayers}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Overseas</div>
                      <div className="font-bold text-amber-300 mt-0.5">{selectedFranchise.composition.overseasPlayers}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Retained</div>
                      <div className="font-bold text-sky-300 mt-0.5">{selectedFranchise.composition.retainedCount}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Purchased</div>
                      <div className="font-bold text-turf mt-0.5">{selectedFranchise.composition.purchasedCount}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Batters</div>
                      <div className="font-bold text-floodlight mt-0.5">{selectedFranchise.composition.batters}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Bowlers</div>
                      <div className="font-bold text-floodlight mt-0.5">{selectedFranchise.composition.bowlers}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">All-Rounders</div>
                      <div className="font-bold text-floodlight mt-0.5">{selectedFranchise.composition.allRounders}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-night-raised border border-night-border">
                      <div className="text-[10px] text-floodlight-muted uppercase">Keepers</div>
                      <div className="font-bold text-floodlight mt-0.5">{selectedFranchise.composition.wicketkeepers}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* A. Retained Players vs B. Auction Purchases */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Retained Players */}
                <div className="rounded-xl bg-night border border-sky-400/25 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-sky-300">
                      Retained Players ({selectedFranchise.retainedPlayers.length})
                    </h3>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-bold uppercase">
                      Pre-Auction Retention
                    </span>
                  </div>

                  {selectedFranchise.retainedPlayers.length === 0 ? (
                    <p className="text-xs text-floodlight-subtle py-4 text-center">
                      No retained players recorded for {selectedFranchise.shortCode}.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedFranchise.retainedPlayers.map(ret => (
                        <div
                          key={ret.playerId}
                          className="p-2.5 rounded-lg bg-night-raised border border-sky-400/20 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-floodlight">{ret.fullName}</div>
                            <div className="text-[11px] text-floodlight-muted">
                              {ret.specialism} · {ret.isOverseas ? 'Overseas' : ret.country}
                              {ret.retentionCategory === 'TRADED_IN' ? ' · Traded' : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-sky-300 tabular-nums">
                              {ret.retentionPriceInr !== null ? formatCurrency(ret.retentionPriceInr) : 'Pending'}
                            </div>
                            <div className="text-[10px] uppercase text-floodlight-subtle">
                              {ret.retentionStatus === 'VERIFIED_RETAINED'
                                ? 'Verified Retained'
                                : ret.retentionStatus === 'TEST_ONLY_RETAINED'
                                  ? 'Test Retained'
                                  : 'Pending'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Auction Purchases */}
                <div className="rounded-xl bg-night border border-turf/25 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-turf">
                      Auction Purchases ({selectedFranchise.auctionPurchases.length})
                    </h3>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-turf/15 text-turf font-bold uppercase">
                      Live Signed
                    </span>
                  </div>

                  {selectedFranchise.auctionPurchases.length === 0 ? (
                    <p className="text-xs text-floodlight-subtle py-4 text-center">
                      No auction purchases recorded for {selectedFranchise.shortCode}.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedFranchise.auctionPurchases.map(buy => (
                        <div
                          key={buy.playerId}
                          className="p-2.5 rounded-lg bg-night-raised border border-night-border flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-floodlight">{buy.fullName}</div>
                            <div className="text-[11px] text-floodlight-muted">
                              {buy.specialism} · {buy.country}
                              {buy.auctionSet && ` · Set ${buy.auctionSet}`}
                              {buy.auctionListNumber && ` (#${buy.auctionListNumber})`}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-flare tabular-nums">
                              {formatCurrency(buy.finalPriceInr)}
                            </div>
                            <div className="text-[10px] text-floodlight-subtle tabular-nums">
                              Base: {formatCurrency(buy.basePriceInr)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FRANCHISE COMPARISON */}
      {activeTab === 'comparison' && (
        <div className="scoreboard-panel rounded-2xl border border-night-border p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-floodlight flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-sky-400" />
              All 10 Franchises Comparison
            </h2>

            <select
              aria-label="Sort franchise comparison"
              value={sortKey}
              onChange={e => setSortKey(e.target.value as ComparisonSortKey)}
              className="bg-night-raised border border-night-border rounded-lg px-3 py-1.5 text-xs font-semibold text-floodlight"
            >
              <option value="auction_desc">Sort: Highest Auction Expenditure</option>
              <option value="purse_desc">Sort: Highest Remaining Purse</option>
              <option value="squad_desc">Sort: Largest Squad</option>
              <option value="retained_desc">Sort: Most Retained Players</option>
              <option value="purchased_desc">Sort: Most Auction Purchases</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-night-border text-[10px] uppercase tracking-wider text-floodlight-muted">
                  <th className="py-2.5 pr-3">Franchise</th>
                  <th className="py-2.5 px-3">Manager</th>
                  <th className="py-2.5 px-3 text-right">Squad</th>
                  <th className="py-2.5 px-3 text-right">Retained</th>
                  <th className="py-2.5 px-3 text-right">Purchased</th>
                  <th className="py-2.5 px-3 text-right">IND / OS</th>
                  <th className="py-2.5 px-3 text-right">Auction Spend</th>
                  <th className="py-2.5 px-3 text-right">Remaining Purse</th>
                  <th className="py-2.5 pl-3 text-right">Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-night-border/60">
                {sortedFranchises.map(f => (
                  <tr
                    key={f.franchiseId}
                    onClick={() => {
                      setSelectedFranchiseId(f.franchiseId);
                      setActiveTab('overview');
                    }}
                    className="hover:bg-night-raised/60 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <FranchiseLogo shortCode={f.shortCode} size={24} color={f.color} />
                        <span className="font-bold text-floodlight">{f.shortCode}</span>
                        <span className="hidden sm:inline text-floodlight-muted">{f.franchiseName}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-floodlight-muted">{f.managerName || 'Unassigned'}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-floodlight tabular-nums">{f.totalSquadSize}</td>
                    <td className="py-2.5 px-3 text-right text-sky-300 tabular-nums">{f.retainedCount}</td>
                    <td className="py-2.5 px-3 text-right text-turf tabular-nums">{f.purchasedCount}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-floodlight-muted">
                      {f.indianPlayerCount} / {f.overseasPlayerCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-flare tabular-nums">
                      {formatCurrency(f.auctionExpenditureInr)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-turf tabular-nums">
                      {formatInrOrPending(f.remainingPurseInr, 'Pending')}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <ComplianceBadge status={f.complianceStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SECTION D – AUCTION HISTORY */}
      {activeTab === 'history' && (
        <div className="scoreboard-panel rounded-2xl border border-night-border p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-floodlight flex items-center gap-2">
              <Gavel className="w-4 h-4 text-flare" />
              Complete Mini Auction History
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-floodlight-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={e => setHistorySearch(e.target.value)}
                  placeholder="Search player, team, set..."
                  className="bg-night-raised border border-night-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-floodlight focus:border-sky-400 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter auction history"
                value={historyFilter}
                onChange={e => setHistoryFilter(e.target.value as 'ALL' | 'SOLD' | 'UNSOLD')}
                className="bg-night-raised border border-night-border rounded-lg px-2.5 py-1.5 text-xs font-semibold text-floodlight"
              >
                <option value="ALL">All Activity</option>
                <option value="SOLD">Sold Only</option>
                <option value="UNSOLD">Unsold Only</option>
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="text-xs text-floodlight-muted py-6 text-center">
              No auction activity matches the current filter. Retained players are shown under Franchise Squads.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-night-border text-[10px] uppercase tracking-wider text-floodlight-muted">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 px-2">Player</th>
                    <th className="py-2 px-2">Set / Round</th>
                    <th className="py-2 px-2">Franchise</th>
                    <th className="py-2 px-2">Manager</th>
                    <th className="py-2 px-2 text-right">Base Price</th>
                    <th className="py-2 px-2 text-right">Final Price</th>
                    <th className="py-2 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-night-border/60">
                  {filteredHistory.map(item => (
                    <tr key={`${item.sequence}-${item.playerId}`} className="hover:bg-night-raised/50">
                      <td className="py-2 pr-2 font-mono text-floodlight-subtle">{item.sequence}</td>
                      <td className="py-2 px-2">
                        <div className="font-bold text-floodlight">{item.playerName}</div>
                        <div className="text-[10px] text-floodlight-muted">{item.specialism} · {item.country}</div>
                      </td>
                      <td className="py-2 px-2 text-floodlight-muted">
                        {item.auctionSet || '—'} · R{item.roundNumber}
                      </td>
                      <td className="py-2 px-2">
                        {item.franchiseShortCode ? (
                          <div className="inline-flex items-center gap-1.5">
                            <FranchiseLogo
                              shortCode={item.franchiseShortCode}
                              size={20}
                              color={item.franchiseColor || '#F9CD05'}
                            />
                            <span className="font-bold text-floodlight">{item.franchiseShortCode}</span>
                          </div>
                        ) : (
                          <span className="text-floodlight-subtle">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-floodlight-muted">{item.winningManagerName || '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-floodlight-muted">
                        {formatCurrency(item.basePriceInr)}
                      </td>
                      <td className="py-2 px-2 text-right font-bold tabular-nums text-flare">
                        {item.status === 'SOLD' ? formatCurrency(item.finalSalePriceInr) : '—'}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            item.status === 'SOLD'
                              ? 'bg-turf/15 text-turf border border-turf/35'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-400/35'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SECTION E – UNSOLD PLAYERS */}
      {activeTab === 'unsold' && (
        <div className="scoreboard-panel rounded-2xl border border-night-border p-4 sm:p-5 space-y-4">
          <h2 className="text-sm font-black uppercase tracking-wider text-floodlight">
            Final Unsold Players ({evaluation.unsoldPlayers.length})
          </h2>

          {evaluation.unsoldPlayers.length === 0 ? (
            <p className="text-xs text-floodlight-muted py-6 text-center">
              Zero unsold players remain in the final unsold pool.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {evaluation.unsoldPlayers.map(u => (
                <div
                  key={u.playerId}
                  className="p-3 rounded-xl bg-night-raised border border-night-border flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-floodlight">{u.playerName}</div>
                    <div className="text-[11px] text-floodlight-muted">
                      {u.specialism} · {u.country}
                    </div>
                    <div className="text-[10px] text-floodlight-subtle mt-0.5">
                      {u.auctionSet ? `Set ${u.auctionSet}` : 'Auction Pool'}
                      {u.auctionListNumber ? ` · List #${u.auctionListNumber}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-floodlight tabular-nums">{formatCurrency(u.basePriceInr)}</div>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[10px] font-bold uppercase">
                      UNSOLD
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SECTION F – FINAL VALIDATION */}
      {activeTab === 'validation' && (
        <div className="scoreboard-panel rounded-2xl border border-night-border p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-night-border">
            <h2 className="text-sm font-black uppercase tracking-wider text-floodlight flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              Final Squad &amp; Accounting Compliance Report
            </h2>
            <ComplianceBadge status={evaluation.globalValidation.overallStatus} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl bg-night border border-turf/30 p-4 space-y-2">
              <div className="font-bold uppercase text-turf flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Valid Checks ({evaluation.globalValidation.validChecks.length})
              </div>
              {evaluation.globalValidation.validChecks.length === 0 ? (
                <p className="text-floodlight-subtle">No verified checks passed yet.</p>
              ) : (
                <ul className="space-y-1 text-floodlight-muted list-disc list-inside">
                  {evaluation.globalValidation.validChecks.map(item => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl bg-night border border-hammer/30 p-4 space-y-2">
              <div className="font-bold uppercase text-hammer flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                Invalid Rules ({evaluation.globalValidation.errors.length})
              </div>
              {evaluation.globalValidation.errors.length === 0 ? (
                <p className="text-floodlight-subtle">No rule or accounting violations detected.</p>
              ) : (
                <ul className="space-y-1 text-hammer list-disc list-inside">
                  {evaluation.globalValidation.errors.map(err => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl bg-night border border-amber-400/30 p-4 space-y-2">
              <div className="font-bold uppercase text-amber-300 flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                Pending Official Rules ({evaluation.globalValidation.pendingOfficialRules.length})
              </div>
              {evaluation.globalValidation.pendingOfficialRules.length === 0 ? (
                <p className="text-floodlight-subtle">All official IPL 2027 rules verified.</p>
              ) : (
                <ul className="space-y-1 text-amber-200/90 list-disc list-inside">
                  {evaluation.globalValidation.pendingOfficialRules.map(p => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
