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
  Shield,
  SkipForward,
  Trophy,
  Wifi,
  WifiOff,
  AlertCircle,
  Info,
} from 'lucide-react';
import { formatCurrency, formatRoleName } from '@/shared/constants';
import { TEAM_COLOR_PALETTE } from '@/shared/team-validation';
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

export const AiAuctionDesktopView: React.FC<AiAuctionViewProps> = ({
  isAuthenticated,
  userName,
  connected,
  loading,
  saving,
  isShareView,
  errorMsg,
  toastMsg,
  teamName,
  teamColor,
  botCount,
  startingPurse,
  timerSeconds,
  botMix,
  setTeamName,
  setTeamColor,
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
  const [selectedTeamId, setSelectedTeamId] = useState<string>('human');

  const human = state?.teams.find((t) => t.is_human) || null;
  const currentPlayer = state?.current_player || null;
  const hasBid = Boolean(state?.current_bidder_id && (state?.current_bid || 0) > 0);
  const leader = state?.teams.find((t) => t.id === state?.current_bidder_id) || null;
  const maxLegal =
    human && currentPlayer ? computeMaxAffordableXiPrice(human.squad, human.purse_remaining, currentPlayer) : 0;

  return (
    <div className="hidden lg:block max-w-7xl mx-auto px-6 xl:px-8 py-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-xl border border-[#4B4449] bg-[#302C30] hover:border-[#F0782D]/60 flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </Link>
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#F5BD18]">
              AI Auction Challenge · Canonical 274 IPL Pool
            </div>
            <h1 className="font-display text-3xl font-black text-white leading-tight">
              {state ? `${state.config.human_team_name} vs ${state.config.bot_count} AI Franchises` : 'SOLO VS AI FRANCHISES'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {state && !isShareView && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold ${
                connected
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-[#4ADE80]'
                  : 'border-red-400/35 bg-red-500/15 text-red-300'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{connected ? 'Live' : 'Reconnecting'}</span>
            </span>
          )}
          <span className="px-3 py-1.5 rounded-full border border-[#4B4449] bg-[#211F21] text-xs font-semibold text-[#C8C1C1]">
            {isAuthenticated ? `Signed in: ${userName}` : 'Guest Mode (Save requires login)'}
          </span>
          {state && (
            <button
              type="button"
              onClick={onNewAuction}
              className="min-h-[40px] px-4 rounded-full border border-[#4B4449] bg-[#302C30] hover:border-[#F0782D]/60 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Auction</span>
            </button>
          )}
        </div>
      </div>

      {/* Banners */}
      {(errorMsg || toastMsg) && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm font-semibold flex items-center gap-2 ${
            errorMsg
              ? 'border-red-500/40 bg-red-950/35 text-red-200'
              : 'border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18]'
          }`}
        >
          {errorMsg ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
          <span>{errorMsg || toastMsg}</span>
        </div>
      )}

      {/* ==================================================================
          SETUP VIEW
         ================================================================== */}
      {!state && (
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-7 rounded-2xl border border-[#F0782D]/40 bg-[#302C30] p-7 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-black text-white">Configure Your Solo Auction</h2>
              <p className="text-xs text-[#C8C1C1] mt-1">
                Play immediately as a guest or logged in. Every team obeys identical 11-player XI rules (max 4 OS, min 1 WK, ₹20L+ reserve).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                  Your Franchise Name
                </label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  maxLength={30}
                  className="w-full h-11 rounded-xl bg-[#302C30] border border-[#4B4449] focus:border-[#F0782D] focus:outline-none px-3.5 text-sm text-white"
                />
              </div>

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-2">
                  Brand Color
                </span>
                <div className="flex items-center gap-2">
                  {TEAM_COLOR_PALETTE.slice(0, 7).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTeamColor(c)}
                      className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                        teamColor === c ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                  AI Opponents: <span className="text-[#F5BD18]">{botCount}</span>
                </label>
                <input
                  type="range"
                  min={AI_MIN_BOTS}
                  max={AI_MAX_BOTS}
                  value={botCount}
                  onChange={(e) => setBotCount(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#C8C1C1] mt-1">
                  <span>1 Rival</span>
                  <span>5 Rivals</span>
                  <span>9 Rivals</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                  Bid Timer: <span className="text-[#F5BD18]">{timerSeconds}s</span>
                </label>
                <input
                  type="range"
                  min={6}
                  max={25}
                  value={timerSeconds}
                  onChange={(e) => setTimerSeconds(Number(e.target.value))}
                  className="w-full accent-[#D6B65D] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#C8C1C1] mt-1">
                  <span>6s Blitz</span>
                  <span>12s Std</span>
                  <span>25s Relaxed</span>
                </div>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-2">
                Starting Purse (Equal For All Teams)
              </span>
              <div className="grid grid-cols-4 gap-2.5">
                {AI_PURSE_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setStartingPurse(preset.value)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold cursor-pointer transition-all ${
                      startingPurse === preset.value
                        ? 'border-[#F0782D] bg-[#F0782D]/18 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1] hover:border-[#4B4449]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-2">
                AI Strategy Mix
              </span>
              <div className="grid grid-cols-4 gap-2.5">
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
                    className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                      botMix === opt.id
                        ? 'border-sky-400 bg-sky-500/15 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1] hover:border-[#4B4449]'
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
              className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] hover:brightness-105 text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Gavel className="w-5 h-5" />
              <span>{loading ? 'Launching AI Room...' : `Start Auction vs ${botCount} AI Team${botCount === 1 ? '' : 's'}`}</span>
            </button>
          </div>

          <div className="col-span-5 flex flex-col gap-5">
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-6 space-y-3.5">
              <h3 className="font-display text-xl font-black text-white">Meet the AI Personalities</h3>
              {BOT_PERSONALITY_LIST.map((pid) => {
                const profile = BOT_PERSONALITY_PROFILES[pid];
                return (
                  <div key={pid} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3.5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-sm text-white">{profile.name}</span>
                      <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${profile.badgeClass}`}>
                        {(profile.minDelayMs / 1000).toFixed(1)}–{(profile.maxDelayMs / 1000).toFixed(1)}s pace
                      </span>
                    </div>
                    <p className="text-xs text-[#C8C1C1] leading-relaxed">{profile.description}</p>
                  </div>
                );
              })}
            </div>

            {isAuthenticated && savedSessions.length > 0 && (
              <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-5">
                <h3 className="font-display text-lg font-black text-white mb-3">Your Saved AI Auctions</h3>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {savedSessions.map((s) => (
                    <button
                      key={s.session_id}
                      type="button"
                      onClick={() => onResumeSaved(s.session_id)}
                      className="w-full text-left rounded-xl border border-[#4B4449] bg-[#302C30] hover:border-[#F0782D]/50 p-3 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-white truncate">
                          {s.human_team_name} vs {s.bot_count} AI
                        </div>
                        <div className="text-[10px] text-[#C8C1C1] uppercase">
                          {s.phase} {s.human_rank ? `· Rank #${s.human_rank} (${s.human_score}/100)` : ''}
                        </div>
                      </div>
                      <span className="text-xs font-mono text-[#F5BD18]">{formatCurrency(s.purse_remaining)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================
          LIVE AUCTION VIEW (3-Column Broadcast Layout)
         ================================================================== */}
      {state && state.phase !== 'completed' && (
        <div className="grid grid-cols-12 gap-5">
          {/* Left 3 cols: All Franchises */}
          <div className="col-span-3 rounded-2xl border border-[#4B4449] bg-[#302C30] p-4 max-h-[760px] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl font-black text-white">Franchises ({state.teams.length})</h2>
              <span className="text-[10px] font-mono text-[#C8C1C1]">Pool {state.remaining_pool_count}</span>
            </div>
            <div className="space-y-2.5">
              {state.teams.map((t) => {
                const isLead = t.id === state.current_bidder_id;
                const profile = t.personality ? BOT_PERSONALITY_PROFILES[t.personality] : null;
                const pct = Math.max(0, Math.min(100, (t.purse_remaining / state.config.starting_purse) * 100));
                return (
                  <div
                    key={t.id}
                    className={`rounded-xl border p-3 transition-all ${
                      isLead
                        ? 'border-[#F0782D] bg-[#302C30]'
                        : t.is_human
                          ? 'border-sky-400/40 bg-[#211F21]'
                          : 'border-[#4B4449] bg-[#302C30]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                        <span className="font-bold text-xs text-white truncate">
                          {t.short_code} {t.is_human ? '(You)' : ''}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold text-[#4ADE80]">
                        {formatCurrency(t.purse_remaining)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#211F21] overflow-hidden mt-2">
                      <div className="h-full bg-[#F0782D]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#C8C1C1] mt-1.5">
                      <span>XI {t.composition.total}/{XI_SQUAD_SIZE}</span>
                      <span>OS {t.composition.overseas}/{XI_MAX_OVERSEAS}</span>
                      <span className={t.composition.wk >= XI_MIN_WICKETKEEPERS ? 'text-[#4ADE80]' : 'text-[#F5BD18]'}>
                        WK {t.composition.wk}
                      </span>
                    </div>
                    {profile && (
                      <span className={`inline-block mt-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${profile.badgeClass}`}>
                        {profile.shortLabel}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center 6 cols: Player Spotlight & Bidding Dock */}
          <div className="col-span-6 flex flex-col gap-4">
            <div className="rounded-2xl border border-[#F0782D]/40 bg-[#302C30] p-6">
              {currentPlayer ? (
                <>
                  <div className="grid grid-cols-[190px_1fr] gap-6 items-center">
                    <PlayerPortrait player={currentPlayer} aspectRatio="4/5" priority />
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#F0782D]/12 border border-[#F0782D]/40 text-[#F5BD18]">
                              {formatRoleName(currentPlayer.role)}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                isPlayerOverseas(currentPlayer)
                                  ? 'bg-purple-500/15 border-purple-400/40 text-[#C084FC]'
                                  : 'bg-emerald-500/15 border-emerald-400/35 text-[#4ADE80]'
                              }`}
                            >
                              {isPlayerOverseas(currentPlayer) ? `OS · ${currentPlayer.country}` : 'India'}
                            </span>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#211F21] text-white">
                              Rating {currentPlayer.player_points}
                            </span>
                          </div>
                          <h2 className="font-display text-4xl font-black text-white leading-tight">
                            {currentPlayer.name}
                          </h2>
                          <p className="text-xs text-[#C8C1C1] mt-1">
                            Base {formatCurrency(currentPlayer.base_price)} {currentPlayer.team ? `· ${currentPlayer.team}` : ''}
                          </p>
                        </div>
                        <CircularTimerRing
                          timerSeconds={state.config.timer_seconds}
                          timerEndsAt={state.timer_ends_at}
                          serverTime={state.server_time}
                          pauseRemainingMs={state.pause_remaining_ms}
                          isPaused={state.is_paused}
                          size={76}
                        />
                      </div>

                      <div className="mt-5 rounded-xl border border-[#F0782D]/40 bg-[#302C30] p-4 flex items-center justify-between">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">
                            {hasBid ? 'Current Highest Bid' : 'Opening Bid'}
                          </div>
                          <div className="font-display text-3xl font-black text-[#F5BD18]">
                            {formatCurrency(hasBid ? state.current_bid : currentPlayer.base_price)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Leading Team</div>
                          <div className="text-sm font-extrabold text-white">
                            {leader ? `${leader.name}${leader.is_human ? ' (You)' : ''}` : 'No bids yet'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bid Controls */}
                  <div className="mt-5 space-y-3">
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
                        className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-base cursor-pointer disabled:opacity-35"
                      >
                        Open Bid at {formatCurrency(currentPlayer.base_price)}
                      </button>
                    ) : (
                      <div className="grid grid-cols-3 gap-3">
                        {AI_BID_INCREMENTS.map((inc) => {
                          const target = state.current_bid + inc.amount;
                          const canBid = Boolean(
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
                              disabled={!canBid}
                              onClick={() => onBidIncrement(inc.amount)}
                              className="min-h-[52px] rounded-xl bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm cursor-pointer disabled:opacity-35"
                            >
                              <div>{inc.label}</div>
                              <div className="text-[11px] opacity-80">{formatCurrency(target)}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={
                          !human ||
                          state.phase !== 'bidding' ||
                          state.current_bidder_id === 'human' ||
                          human.has_passed_current
                        }
                        onClick={onPass}
                        className="flex-1 min-h-[44px] rounded-full border border-[#4B4449] bg-[#211F21] hover:bg-[#302C30]/[0.08] text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-35"
                      >
                        <SkipForward className="w-4 h-4" />
                        <span>{human?.has_passed_current ? 'Passed' : 'Pass Player'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={state.is_paused ? onResume : onPause}
                        className="min-h-[44px] px-6 rounded-full border border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18] font-bold text-sm flex items-center gap-2 cursor-pointer"
                      >
                        {state.is_paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                        <span>{state.is_paused ? 'Resume' : 'Pause'}</span>
                      </button>
                    </div>

                    {human && (
                      <div className="flex items-center justify-between text-xs text-[#C8C1C1] pt-1">
                        <span>Your Purse: <strong className="text-[#4ADE80]">{formatCurrency(human.purse_remaining)}</strong></span>
                        <span>Max Legal Bid: <strong className="text-[#F5BD18]">{formatCurrency(maxLegal)}</strong></span>
                        <span>XI: <strong className="text-white">{human.composition.total}/{XI_SQUAD_SIZE}</strong></span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-16 text-center">
                  <div className="w-10 h-10 rounded-full border-2 border-[#F0782D] border-t-transparent animate-spin mx-auto mb-3" />
                  <p className="text-sm font-bold text-white">
                    {state.phase === 'paused' ? 'Paused — click Resume to continue' : 'Bringing up next player...'}
                  </p>
                  {state.phase === 'paused' && (
                    <button
                      type="button"
                      onClick={onResume}
                      className="mt-4 min-h-[44px] px-6 rounded-full bg-[#F0782D] text-white font-extrabold text-sm cursor-pointer"
                    >
                      Resume Auction
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Your Squad Progress */}
            {human && (
              <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18]">
                    Your Squad ({human.squad.length}/{XI_SQUAD_SIZE})
                  </h3>
                  <span className="text-[11px] text-[#C8C1C1]">
                    OS {human.composition.overseas}/{XI_MAX_OVERSEAS} · WK {human.composition.wk}/{XI_MIN_WICKETKEEPERS}+
                  </span>
                </div>
                {human.squad.length === 0 ? (
                  <p className="text-xs text-[#716D65]">No players signed yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {human.squad.map((item) => (
                      <div key={item.player_id} className="rounded-lg bg-[#302C30] border border-[#4B4449] p-2 text-xs">
                        <div className="font-bold text-white truncate">{item.player.name}</div>
                        <div className="flex items-center justify-between text-[10px] text-[#C8C1C1] mt-0.5">
                          <span>{formatRoleName(item.player.role)}</span>
                          <span className="font-mono text-[#F5BD18]">{formatCurrency(item.bought_for)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right 3 cols: Bid History & Feed */}
          <div className="col-span-3 flex flex-col gap-4">
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18] mb-2.5">
                Live Bid Activity
              </h3>
              {state.bids.length === 0 ? (
                <p className="text-xs text-[#716D65]">Waiting for opening bid...</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {state.bids.map((b) => (
                    <div key={b.id} className="rounded-lg bg-[#302C30] border border-[#4B4449] p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">
                          <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: b.team_color }} />
                          {b.team_short_code}
                        </span>
                        <span className="font-mono font-bold text-[#F5BD18]">{formatCurrency(b.amount)}</span>
                      </div>
                      {b.reasoning && !b.is_human && (
                        <div className="text-[10px] text-[#C8C1C1] mt-1">{b.reasoning}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-4 flex-1">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18] mb-2.5">
                Hammer Feed
              </h3>
              <div className="space-y-1.5 max-h-72 overflow-y-auto text-[11px] text-[#C8C1C1]">
                {state.recent_events.slice(0, 12).map((ev) => (
                  <div key={ev.id} className="leading-snug py-0.5 border-b border-white/[0.04] last:border-0">
                    {ev.text}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================
          RESULTS VIEW
         ================================================================== */}
      {state && state.phase === 'completed' && state.rankings.length > 0 && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#F0782D]/55 bg-gradient-to-br from-[#302C30] via-[#3A3032] to-[#702326]/35 p-8 text-center">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-[#F5BD18]">
              AI Auction Challenge Winner
            </div>
            <h2 className="font-display text-5xl font-black text-white mt-1">
              {state.rankings[0].team_name} {state.rankings[0].is_human ? '(You!)' : ''}
            </h2>
            <p className="text-sm text-[#C8C1C1] mt-2">
              Team Rating <strong className="text-[#F5BD18]">{state.rankings[0].total_score}/100</strong> · Spent{' '}
              <strong>{formatCurrency(state.rankings[0].amount_spent)}</strong> · Purse Left{' '}
              <strong className="text-[#4ADE80]">{formatCurrency(state.rankings[0].purse_remaining)}</strong>
            </p>

            {!isShareView && (
              <div className="flex items-center justify-center gap-3 mt-5">
                {isAuthenticated ? (
                  <button
                    type="button"
                    disabled={saving || state.is_saved}
                    onClick={onSaveResult}
                    className="min-h-[44px] px-6 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[#4ADE80] font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {state.is_saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                    <span>{state.is_saved ? 'Saved to Account' : saving ? 'Saving...' : 'Save Result'}</span>
                  </button>
                ) : (
                  <Link
                    href="/login?redirect=%2Fai-auction"
                    className="min-h-[44px] px-6 rounded-full border border-[#F0782D]/45 bg-[#302C30] text-[#F5BD18] font-bold text-sm inline-flex items-center gap-2"
                  >
                    <Shield className="w-4 h-4" />
                    <span>Log In to Save Result</span>
                  </Link>
                )}
              </div>
            )}
          </div>

          <AiResultShareCard state={state} />

          {/* Rankings Table with Explainable Comparisons */}
          <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] overflow-hidden">
            <table className="w-full text-left">
              <thead className="border-b border-[#4B4449] text-[10px] uppercase tracking-wider text-[#C8C1C1]">
                <tr>
                  <th className="py-3.5 px-4">Rank</th>
                  <th className="py-3.5 px-4">Franchise</th>
                  <th className="py-3.5 px-4">Strategy</th>
                  <th className="py-3.5 px-4 text-center">Score</th>
                  <th className="py-3.5 px-4 text-right">Purse Left</th>
                  <th className="py-3.5 px-4">Why Ranked Here</th>
                </tr>
              </thead>
              <tbody>
                {state.rankings.map((row) => (
                  <tr
                    key={row.team_id}
                    className={`border-b border-[#4B4449] last:border-0 text-sm cursor-pointer hover:bg-[#211F21] ${
                      row.is_human ? 'bg-sky-500/[0.07]' : ''
                    }`}
                    onClick={() => setSelectedTeamId(row.team_id)}
                  >
                    <td className="py-3.5 px-4 font-display text-xl font-black text-[#F5BD18]">#{row.rank}</td>
                    <td className="py-3.5 px-4 font-bold text-white">
                      <span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: row.team_color }} />
                      {row.team_name} {row.is_human && <span className="text-[10px] text-[#F5BD18] ml-1">YOU</span>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#C8C1C1]">
                      {row.personality ? BOT_PERSONALITY_PROFILES[row.personality].name : 'Human Manager'}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold text-[#F5BD18]">{row.total_score}/100</td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#4ADE80]">
                      {formatCurrency(row.purse_remaining)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#C8C1C1]">{row.comparison_note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Selected Team Squad Inspector */}
          {(() => {
            const selected = state.rankings.find((r) => r.team_id === selectedTeamId) || state.rankings[0];
            return (
              <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h3 className="font-display text-2xl font-black text-white">{selected.team_name}</h3>
                    <p className="text-xs text-[#C8C1C1] mt-0.5">{selected.personality_description}</p>
                  </div>
                  <div className="flex gap-2">
                    {state.rankings.map((r) => (
                      <button
                        key={r.team_id}
                        type="button"
                        onClick={() => setSelectedTeamId(r.team_id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                          selected.team_id === r.team_id
                            ? 'border-[#F0782D] bg-[#F0782D]/12 text-[#F5BD18]'
                            : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1]'
                        }`}
                      >
                        {r.team_short_code}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2.5">
                  {selected.squad.map((item) => (
                    <div key={item.player_id} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3">
                      <div className="font-bold text-xs text-white truncate">{item.player.name}</div>
                      <div className="text-[10px] text-[#C8C1C1] mt-0.5">
                        {formatRoleName(item.player.role)} · {item.player.country}
                      </div>
                      <div className="font-mono text-xs font-bold text-[#F5BD18] mt-1">
                        {formatCurrency(item.bought_for)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
