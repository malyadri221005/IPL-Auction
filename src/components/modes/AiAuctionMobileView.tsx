'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Trophy,
  AlertCircle,
  Info,
  Minus,
  Plus,
} from 'lucide-react';
import { formatCurrency, formatRoleName } from '@/shared/constants';
import {
  AI_BID_INCREMENTS,
  AI_MAX_BOTS,
  AI_MIN_BOTS,
  AI_PURSE_PRESETS,
  BOT_PERSONALITY_LIST,
  BOT_PERSONALITY_PROFILES,
  AiBotMixMode,
} from '@/shared/ai-auction';
import {
  XI_MAX_OVERSEAS,
  XI_MIN_WICKETKEEPERS,
  XI_SQUAD_SIZE,
  computeMaxAffordableXiPrice,
  isPlayerOverseas,
  validateXiPlayerAddition,
} from '@/shared/ipl-xi-rules';
import { PlayerPortrait } from '@/components/PlayerPortrait';
import { CircularTimerRing } from '@/components/CircularTimerRing';
import { AiResultShareCard } from './AiResultShareCard';
import type { AiAuctionViewProps } from './ai-auction-view-types';

/**
 * Independently designed Mobile UI (`lg:hidden`) for AI Auction Challenge.
 * Built specifically for 393px phone viewports with zero horizontal scrolling,
 * 44px+ touch targets, compact horizontal player card, sticky thumb-zone bid
 * dock, and segmented tabs (`Feed` | `Rivals` | `My XI`).
 */
export const AiAuctionMobileView: React.FC<AiAuctionViewProps> = ({
  isAuthenticated,
  loading,
  saving,
  isShareView,
  errorMsg,
  toastMsg,
  teamName,
  botCount,
  startingPurse,
  timerSeconds,
  botMix,
  setTeamName,
  setBotCount,
  setStartingPurse,
  setTimerSeconds,
  setBotMix,
  state,
  savedSessions,
  onCreateAndStart,
  onResumeSaved,
  onBidOpening,
  onBidIncrement,
  onPass,
  onPause,
  onResume,
  onSaveResult,
  onNewAuction,
}) => {
  const [activeTab, setActiveTab] = useState<'feed' | 'rivals' | 'squad'>('feed');
  const [expandedRankId, setExpandedRankId] = useState<string | null>(null);

  const human = state?.teams.find((t) => t.is_human) || null;
  const currentPlayer = state?.current_player || null;
  const hasBid = Boolean(state?.current_bidder_id && (state?.current_bid || 0) > 0);
  const leader = state?.teams.find((t) => t.id === state?.current_bidder_id) || null;
  const maxLegal =
    human && currentPlayer ? computeMaxAffordableXiPrice(human.squad, human.purse_remaining, currentPlayer) : 0;

  return (
    <div className="lg:hidden w-full px-3.5 pt-3 pb-28 overflow-x-hidden">
      {/* Compact Sticky App Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#4B4449]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/"
            aria-label="Back to Home"
            className="w-10 h-10 rounded-xl border border-[#4B4449] bg-[#302C30] flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </Link>
          <div className="min-w-0">
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-[#F5BD18]">
              AI Auction
            </div>
            <div className="font-display text-lg font-black text-white truncate leading-tight">
              {state ? `vs ${state.config.bot_count} Bots` : 'Solo vs Bots'}
            </div>
          </div>
        </div>

        {state && (
          <button
            type="button"
            onClick={onNewAuction}
            aria-label="New Auction"
            className="min-h-[40px] px-3 rounded-xl border border-[#4B4449] bg-[#302C30] text-[11px] font-bold text-white flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        )}
      </div>

      {/* Inline Feedback Banner */}
      {(errorMsg || toastMsg) && (
        <div
          className={`mb-3 rounded-xl border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            errorMsg
              ? 'border-red-500/40 bg-red-950/35 text-red-200'
              : 'border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18]'
          }`}
        >
          {errorMsg ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
          <span className="leading-snug">{errorMsg || toastMsg}</span>
        </div>
      )}

      {/* ==================================================================
          MOBILE SETUP
         ================================================================== */}
      {!state && (
        <div className="flex flex-col gap-3.5">
          <div className="rounded-2xl border border-sky-400/35 bg-[#302C30] p-4 space-y-4">
            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Team Name
              </label>
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                maxLength={30}
                className="w-full h-11 rounded-xl bg-[#302C30] border border-[#4B4449] px-3 text-sm text-white focus:border-[#F0782D] focus:outline-none"
              />
            </div>

            {/* Thumb-friendly Bot Count Stepper */}
            <div>
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                AI Opponents
              </span>
              <div className="flex items-center justify-between rounded-xl bg-[#302C30] border border-[#4B4449] p-1.5">
                <button
                  type="button"
                  onClick={() => setBotCount(Math.max(AI_MIN_BOTS, botCount - 1))}
                  className="w-11 h-11 rounded-lg bg-[#211F21] flex items-center justify-center text-white"
                  aria-label="Decrease bots"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="text-center">
                  <div className="font-display text-2xl font-black text-[#F5BD18] leading-none">{botCount}</div>
                  <div className="text-[10px] text-[#C8C1C1]">AI Team{botCount === 1 ? '' : 's'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setBotCount(Math.min(AI_MAX_BOTS, botCount + 1))}
                  className="w-11 h-11 rounded-lg bg-[#211F21] flex items-center justify-center text-white"
                  aria-label="Increase bots"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Purse Chips */}
            <div>
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Starting Purse
              </span>
              <div className="grid grid-cols-2 gap-2">
                {AI_PURSE_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setStartingPurse(p.value)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold ${
                      startingPurse === p.value
                        ? 'border-[#F0782D] bg-[#F0782D]/18 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Timer Chips */}
            <div>
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Bid Timer
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[8, 12, 18].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setTimerSeconds(sec)}
                    className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                      timerSeconds === sec
                        ? 'border-sky-400 bg-sky-500/15 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Strategy Selector */}
            <div>
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Bot Strategy Mix
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'MIXED', label: 'Mixed Trio' },
                    { id: 'STAR_CHASER', label: 'Star Chasers' },
                    { id: 'BARGAIN_HUNTER', label: 'Bargain Hunters' },
                    { id: 'BALANCED_BUILDER', label: 'Balanced' },
                  ] as Array<{ id: AiBotMixMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBotMix(opt.id)}
                    className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                      botMix === opt.id
                        ? 'border-sky-400 bg-sky-500/15 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={onCreateAndStart}
              className="w-full min-h-[50px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Gavel className="w-4 h-4" />
              <span>{loading ? 'Starting...' : `Start vs ${botCount} AI`}</span>
            </button>
          </div>

          {/* Personality Legend */}
          <div className="space-y-2">
            {BOT_PERSONALITY_LIST.map((pid) => {
              const p = BOT_PERSONALITY_PROFILES[pid];
              return (
                <div key={pid} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-white">{p.name}</span>
                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${p.badgeClass}`}>
                      {(p.minDelayMs / 1000).toFixed(1)}–{(p.maxDelayMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <p className="text-[11px] text-[#C8C1C1] mt-1 leading-snug">{p.description}</p>
                </div>
              );
            })}
          </div>

          {isAuthenticated && savedSessions.length > 0 && (
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-3.5 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18]">Saved Sessions</div>
              {savedSessions.slice(0, 4).map((s) => (
                <button
                  key={s.session_id}
                  type="button"
                  onClick={() => onResumeSaved(s.session_id)}
                  className="w-full text-left rounded-xl border border-[#4B4449] bg-[#302C30] p-3 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold text-white truncate">
                    {s.human_team_name} vs {s.bot_count}
                  </span>
                  <span className="text-[11px] font-mono text-[#F5BD18]">
                    {s.human_rank ? `#${s.human_rank}` : s.phase}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================
          MOBILE LIVE AUCTION
         ================================================================== */}
      {state && state.phase !== 'completed' && (
        <div className="space-y-3">
          {/* Compact Purse / XI Status Bar */}
          {human && (
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#302C30] border border-[#4B4449] p-2 text-center">
              <div>
                <div className="text-[9px] text-[#C8C1C1] uppercase">Purse</div>
                <div className="font-mono text-xs font-black text-[#4ADE80]">
                  {formatCurrency(human.purse_remaining)}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#C8C1C1] uppercase">XI</div>
                <div className="font-mono text-xs font-black text-white">
                  {human.composition.total}/{XI_SQUAD_SIZE}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#C8C1C1] uppercase">OS</div>
                <div className="font-mono text-xs font-black text-[#C084FC]">
                  {human.composition.overseas}/{XI_MAX_OVERSEAS}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#C8C1C1] uppercase">WK</div>
                <div className={`font-mono text-xs font-black ${human.composition.wk >= XI_MIN_WICKETKEEPERS ? 'text-[#4ADE80]' : 'text-[#F5BD18]'}`}>
                  {human.composition.wk}/{XI_MIN_WICKETKEEPERS}+
                </div>
              </div>
            </div>
          )}

          {/* Compact Player Card */}
          <div className="rounded-2xl border border-[#F0782D]/40 bg-[#302C30] p-3.5">
            {currentPlayer ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-20 shrink-0">
                    <PlayerPortrait player={currentPlayer} aspectRatio="4/5" priority />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-1 mb-1">
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#F0782D]/12 text-[#F5BD18]">
                        {formatRoleName(currentPlayer.role)}
                      </span>
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#211F21] text-white">
                        {isPlayerOverseas(currentPlayer) ? 'OS' : 'IND'} · {currentPlayer.player_points}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-black text-white leading-tight truncate">
                      {currentPlayer.name}
                    </h2>
                    <div className="text-[11px] text-[#C8C1C1] mt-0.5">
                      Base {formatCurrency(currentPlayer.base_price)}
                    </div>
                  </div>
                  <CircularTimerRing
                    timerSeconds={state.config.timer_seconds}
                    timerEndsAt={state.timer_ends_at}
                    serverTime={state.server_time}
                    pauseRemainingMs={state.pause_remaining_ms}
                    isPaused={state.is_paused}
                    size={56}
                  />
                </div>

                {/* Bid Strip */}
                <div className="mt-3 rounded-xl border border-[#F0782D]/35 bg-[#302C30] p-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-[#C8C1C1]">
                      {hasBid ? 'Highest Bid' : 'Opening Bid'}
                    </div>
                    <div className="font-display text-2xl font-black text-[#F5BD18] leading-none">
                      {formatCurrency(hasBid ? state.current_bid : currentPlayer.base_price)}
                    </div>
                  </div>
                  <div className="text-right min-w-0">
                    <div className="text-[9px] uppercase tracking-wider text-[#C8C1C1]">Leader</div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {leader ? `${leader.short_code}${leader.is_human ? ' (You)' : ''}` : 'Open'}
                    </div>
                  </div>
                </div>

                {/* Thumb-Friendly Bid Actions */}
                <div className="mt-3 space-y-2">
                  {!hasBid ? (
                    <button
                      type="button"
                      disabled={
                        !human ||
                        state.phase !== 'bidding' ||
                        state.is_paused ||
                        !validateXiPlayerAddition(human.squad, human.purse_remaining, currentPlayer, currentPlayer.base_price).valid
                      }
                      onClick={onBidOpening}
                      className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm disabled:opacity-35"
                    >
                      Bid {formatCurrency(currentPlayer.base_price)}
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {AI_BID_INCREMENTS.map((inc) => {
                        const target = state.current_bid + inc.amount;
                        const ok = Boolean(
                          human &&
                            state.phase === 'bidding' &&
                            !state.is_paused &&
                            state.current_bidder_id !== 'human' &&
                            !human.has_passed_current &&
                            validateXiPlayerAddition(human.squad, human.purse_remaining, currentPlayer, target).valid
                        );
                        return (
                          <button
                            key={inc.amount}
                            type="button"
                            disabled={!ok}
                            onClick={() => onBidIncrement(inc.amount)}
                            className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-xs disabled:opacity-35"
                          >
                            <div>{inc.label}</div>
                            <div className="text-[10px] opacity-80">{formatCurrency(target)}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={
                        !human ||
                        state.phase !== 'bidding' ||
                        state.current_bidder_id === 'human' ||
                        human.has_passed_current
                      }
                      onClick={onPass}
                      className="flex-1 min-h-[44px] rounded-full border border-[#4B4449] bg-[#211F21] text-xs font-bold text-white flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>{human?.has_passed_current ? 'Passed' : 'Pass'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={state.is_paused ? onResume : onPause}
                      className="min-h-[44px] px-4 rounded-full border border-[#F0782D]/40 bg-[#302C30] text-xs font-bold text-[#F5BD18] flex items-center gap-1.5"
                    >
                      {state.is_paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{state.is_paused ? 'Resume' : 'Pause'}</span>
                    </button>
                  </div>

                  {human && (
                    <div className="text-[10.5px] text-center text-[#C8C1C1]">
                      Max legal bid: <strong className="text-[#F5BD18]">{formatCurrency(maxLegal)}</strong>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm font-bold text-white">
                  {state.phase === 'paused' ? 'Paused — tap Resume to continue' : 'Loading next player...'}
                </p>
                {state.phase === 'paused' && (
                  <button
                    type="button"
                    onClick={onResume}
                    className="mt-3 min-h-[44px] px-6 rounded-full bg-[#F0782D] text-white font-extrabold text-sm"
                  >
                    Resume
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Segmented Drawer Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#302C30] border border-[#4B4449] p-1">
            {[
              { id: 'feed', label: 'Feed' },
              { id: 'rivals', label: `Teams (${state.teams.length})` },
              { id: 'squad', label: `My XI (${human?.squad.length || 0})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                className={`min-h-[40px] rounded-lg text-xs font-bold ${
                  activeTab === t.id ? 'bg-[#F0782D] text-white' : 'text-[#C8C1C1]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'feed' && (
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-3.5 space-y-2">
              {state.bids.slice(0, 6).map((b) => (
                <div key={b.id} className="flex items-center justify-between text-xs border-b border-[#4B4449] pb-1.5 last:border-0">
                  <span className="font-bold text-white">
                    {b.team_short_code} {b.is_human ? '(You)' : ''}
                  </span>
                  <span className="font-mono font-bold text-[#F5BD18]">{formatCurrency(b.amount)}</span>
                </div>
              ))}
              {state.recent_events.slice(0, 6).map((ev) => (
                <div key={ev.id} className="text-[11px] text-[#C8C1C1] leading-snug">{ev.text}</div>
              ))}
            </div>
          )}

          {activeTab === 'rivals' && (
            <div className="space-y-2">
              {state.teams.map((t) => (
                <div key={t.id} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-white truncate">
                      {t.short_code} · {t.personality_label}
                    </div>
                    <div className="text-[10px] text-[#C8C1C1]">
                      XI {t.composition.total}/11 · OS {t.composition.overseas}/4 · WK {t.composition.wk}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#4ADE80] shrink-0">
                    {formatCurrency(t.purse_remaining)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'squad' && (
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-3.5 space-y-2">
              {!human || human.squad.length === 0 ? (
                <p className="text-xs text-[#716D65] text-center py-3">No players purchased yet.</p>
              ) : (
                human.squad.map((item) => (
                  <div key={item.player_id} className="flex items-center justify-between gap-2 text-xs border-b border-[#4B4449] pb-2 last:border-0">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{item.player.name}</div>
                      <div className="text-[10px] text-[#C8C1C1]">{formatRoleName(item.player.role)} · {item.player.country}</div>
                    </div>
                    <span className="font-mono font-bold text-[#F5BD18] shrink-0">{formatCurrency(item.bought_for)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================
          MOBILE RESULTS
         ================================================================== */}
      {state && state.phase === 'completed' && state.rankings.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#F0782D]/50 bg-gradient-to-br from-[#302C30] to-[#702326]/30 p-5 text-center">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F5BD18]">Champion</div>
            <h2 className="font-display text-3xl font-black text-white mt-0.5">{state.rankings[0].team_name}</h2>
            <p className="text-xs text-[#C8C1C1] mt-1">
              Score <strong className="text-[#F5BD18]">{state.rankings[0].total_score}/100</strong> · Left{' '}
              <strong className="text-[#4ADE80]">{formatCurrency(state.rankings[0].purse_remaining)}</strong>
            </p>

            {!isShareView && (
              <div className="mt-4">
                {isAuthenticated ? (
                  <button
                    type="button"
                    disabled={saving || state.is_saved}
                    onClick={onSaveResult}
                    className="w-full min-h-[46px] rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[#4ADE80] font-bold text-sm flex items-center justify-center gap-2"
                  >
                    {state.is_saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                    <span>{state.is_saved ? 'Saved to Account' : saving ? 'Saving...' : 'Save Result'}</span>
                  </button>
                ) : (
                  <Link
                    href="/login?redirect=%2Fai-auction"
                    className="w-full min-h-[46px] rounded-full border border-[#F0782D]/45 bg-[#302C30] text-[#F5BD18] font-bold text-sm flex items-center justify-center"
                  >
                    Log In to Save Result
                  </Link>
                )}
              </div>
            )}
          </div>

          <AiResultShareCard state={state} />

          <div className="space-y-2.5">
            {state.rankings.map((r) => {
              const isOpen = expandedRankId === r.team_id;
              return (
                <div key={r.team_id} className="rounded-2xl border border-[#4B4449] bg-[#302C30] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedRankId(isOpen ? null : r.team_id)}
                    className="w-full p-3.5 text-left flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">
                        #{r.rank} {r.team_name} {r.is_human ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-[#C8C1C1] mt-0.5">{r.comparison_note}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-black text-[#F5BD18]">{r.total_score}/100</div>
                      <div className="text-[10px] text-[#4ADE80]">{formatCurrency(r.purse_remaining)}</div>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-[#4B4449] space-y-1.5">
                      {r.squad.map((item) => (
                        <div key={item.player_id} className="flex items-center justify-between text-xs">
                          <span className="text-white truncate">{item.player.name}</span>
                          <span className="font-mono text-[#F5BD18] shrink-0">{formatCurrency(item.bought_for)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
