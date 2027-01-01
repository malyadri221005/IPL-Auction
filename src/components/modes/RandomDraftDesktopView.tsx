'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Save,
  Shield,
  Shuffle,
  SkipForward,
  Sparkles,
  Trophy,
  AlertCircle,
  Info,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatRoleName } from '@/shared/constants';
import { DRAFT_MAX_SKIPS, DRAFT_PURSE_PRESETS } from '@/shared/random-draft';
import { XI_MAX_OVERSEAS, XI_MIN_WICKETKEEPERS, XI_SQUAD_SIZE } from '@/shared/ipl-xi-rules';
import { PlayerPortrait } from '@/components/PlayerPortrait';
import { DraftResultShareCard } from './DraftResultShareCard';
import type { RandomDraftViewProps } from './random-draft-view-types';

export const RandomDraftDesktopView: React.FC<RandomDraftViewProps> = ({
  isAuthenticated,
  userName,
  loading,
  acting,
  saving,
  isShareView,
  errorMsg,
  toastMsg,
  teamName,
  startingPurse,
  setTeamName,
  setStartingPurse,
  state,
  savedDrafts,
  onStart,
  onPick,
  onSkip,
  onSaveResult,
  onResumeSaved,
  onRestart,
}) => {
  const offer = state?.current_offer || null;

  return (
    <div className="hidden lg:block max-w-7xl mx-auto px-6 xl:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-xl border border-[#4B4449] bg-[#302C30] hover:border-[#F0782D]/60 flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </Link>
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#F5BD18]">
              <Shuffle className="w-3.5 h-3.5" />
              <span>Random Pick Draft · Canonical 274 IPL Pool</span>
            </div>
            <h1 className="font-display text-3xl font-black text-white leading-tight">
              {state ? state.config.team_name : 'RANDOM PICK DRAFT'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3 py-1.5 rounded-full border border-[#4B4449] bg-[#211F21] text-xs font-semibold text-[#C8C1C1]">
            {isAuthenticated ? `Signed in: ${userName}` : 'Guest Mode (Save requires login)'}
          </span>
          {state && (
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[40px] px-4 rounded-full border border-[#4B4449] bg-[#302C30] hover:border-[#F0782D]/60 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Draft</span>
            </button>
          )}
        </div>
      </div>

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

      {/* SETUP & INSTRUCTIONS */}
      {!state && (
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-7 rounded-2xl border border-orange-400/35 bg-[#302C30] p-7 space-y-6">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F5BD18] mb-2">
                Fast Solo Challenge
              </div>
              <h2 className="font-display text-3xl font-black text-white">Build Your Blind-Draw IPL XI</h2>
              <p className="text-sm text-[#C8C1C1] mt-2 leading-relaxed">
                One random eligible IPL player is revealed at a time at a server-calculated <strong className="text-[#F5BD18]">fixed price</strong>. Pick them for your squad or burn one of your <strong className="text-[#F5BD18]">3 skips</strong>.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Your Team Name
              </label>
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                maxLength={30}
                className="w-full h-11 rounded-xl bg-[#302C30] border border-[#4B4449] focus:border-orange-400 focus:outline-none px-3.5 text-sm text-white"
              />
            </div>

            <div>
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-2">
                <Wallet className="w-3.5 h-3.5 text-[#F5BD18]" />
                <span>Starting Purse</span>
              </span>
              <div className="grid grid-cols-4 gap-2.5">
                {DRAFT_PURSE_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setStartingPurse(p.value)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold cursor-pointer ${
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

            <button
              type="button"
              disabled={loading}
              onClick={onStart}
              className="w-full min-h-[52px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] hover:brightness-105 text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Shuffle className="w-5 h-5" />
              <span>{loading ? 'Drawing First Player...' : 'Start Random Pick Draft'}</span>
            </button>
          </div>

          <div className="col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-6 space-y-3 text-xs text-[#C8C1C1]">
              <h3 className="font-display text-xl font-black text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#F5BD18]" />
                <span>How It Works</span>
              </h3>
              <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" /><span><strong>11 players total</strong> with max 4 overseas and at least 1 wicketkeeper.</span></p>
              <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" /><span><strong>Fixed Price Formula:</strong> Computed strictly server-side from base price and player rating (₹75L–₹18Cr range, rounded to ₹25L).</span></p>
              <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" /><span><strong>3 Skips Maximum:</strong> Once all 3 skips are spent, every remaining reveal must be picked.</span></p>
              <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" /><span><strong>Safe Reserves:</strong> Server only reveals players you can legally pick without deadlocking your XI.</span></p>
              <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" /><span><strong>5-Pillar Score:</strong> Final XI is graded with the existing Sports Auction scoring engine.</span></p>
            </div>

            {isAuthenticated && savedDrafts.length > 0 && (
              <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-5">
                <h3 className="font-display text-lg font-black text-white mb-3">Saved Drafts</h3>
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {savedDrafts.map((d) => (
                    <button
                      key={d.session_id}
                      type="button"
                      onClick={() => onResumeSaved(d.session_id)}
                      className="w-full text-left rounded-xl border border-[#4B4449] bg-[#302C30] hover:border-orange-400/50 p-3 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-xs text-white">{d.team_name}</div>
                        <div className="text-[10px] text-[#C8C1C1] uppercase">
                          {d.phase} {d.score !== null ? `· ${d.score}/100 (${d.grade})` : `· ${d.skips_used}/3 skips`}
                        </div>
                      </div>
                      <span className="font-mono text-xs text-[#F5BD18]">{formatCurrency(d.purse_remaining)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACTIVE DRAFT */}
      {state && state.phase === 'active' && offer && (
        <div className="grid grid-cols-12 gap-6">
          {/* Left 7 cols: Prominent Player Reveal & PICK/SKIP */}
          <div className="col-span-7 rounded-2xl border border-orange-400/40 bg-[#302C30] p-7">
            <div className="flex items-center justify-between mb-5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18]">
                Pick #{state.composition.total + 1} of {XI_SQUAD_SIZE}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#C8C1C1] mr-1">Skips Left:</span>
                {Array.from({ length: DRAFT_MAX_SKIPS }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-3.5 h-3.5 rounded-full border ${
                      i < state.skips_remaining
                        ? 'bg-orange-400 border-orange-300'
                        : 'bg-[#211F21] border-[#4B4449]'
                    }`}
                  />
                ))}
                <span className="font-mono text-xs font-black text-[#F5BD18] ml-1">
                  {state.skips_remaining}/{DRAFT_MAX_SKIPS}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-[230px_1fr] gap-7 items-center">
              <PlayerPortrait player={offer.player} aspectRatio="4/5" priority />

              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-[#F0782D]/12 border border-[#F0782D]/40 text-[#F5BD18]">
                      {formatRoleName(offer.player.role)}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                        offer.is_overseas
                          ? 'bg-purple-500/15 border-purple-400/40 text-[#C084FC]'
                          : 'bg-emerald-500/15 border-emerald-400/35 text-[#4ADE80]'
                      }`}
                    >
                      {offer.is_overseas ? `Overseas · ${offer.player.country}` : 'India'}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#211F21] text-white">
                      Rating {offer.rating}
                    </span>
                  </div>
                  <h2 className="font-display text-4xl xl:text-5xl font-black text-white leading-none">
                    {offer.player.name}
                  </h2>
                  <p className="text-xs text-[#C8C1C1] mt-2">
                    Base Price: <strong className="text-white">{formatCurrency(offer.player.base_price)}</strong>
                    {offer.player.team ? ` · ${offer.player.team}` : ''}
                  </p>
                </div>

                {/* Fixed Draft Price Box */}
                <div className="rounded-xl border border-[#F0782D]/40 bg-[#302C30] p-4">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#F5BD18] font-bold">
                    Fixed Draft Price
                  </div>
                  <div className="font-display text-4xl font-black text-[#F5BD18] leading-tight mt-0.5">
                    {formatCurrency(offer.fixed_price)}
                  </div>
                  <div className="text-[11px] text-[#C8C1C1] mt-1">{offer.pricing_note}</div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={onPick}
                    className="min-h-[54px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] hover:brightness-105 text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>{acting ? 'Drafting...' : 'PICK'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={acting || state.skips_remaining <= 0}
                    onClick={onSkip}
                    className="min-h-[54px] rounded-full border border-orange-400/50 bg-orange-500/12 hover:bg-orange-500/20 text-[#F5BD18] font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-35"
                  >
                    <SkipForward className="w-5 h-5" />
                    <span>{state.skips_remaining > 0 ? `SKIP (${state.skips_remaining})` : 'NO SKIPS LEFT'}</span>
                  </button>
                </div>

                {state.skips_remaining === 0 && (
                  <p className="text-[11px] text-[#F5BD18] font-semibold">
                    All 3 skips used — you must pick this player to continue building your XI.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Purse & Live Squad Dashboard */}
          <div className="col-span-5 rounded-2xl border border-[#4B4449] bg-[#302C30] p-5 flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#302C30] border border-[#4B4449] p-3 text-center">
                <div className="text-[9.5px] uppercase text-[#C8C1C1]">Purse Left</div>
                <div className="font-display text-xl font-black text-[#4ADE80]">
                  {formatCurrency(state.purse_remaining)}
                </div>
              </div>
              <div className="rounded-xl bg-[#302C30] border border-[#4B4449] p-3 text-center">
                <div className="text-[9.5px] uppercase text-[#C8C1C1]">Overseas</div>
                <div className="font-display text-xl font-black text-[#C084FC]">
                  {state.composition.overseas}/{XI_MAX_OVERSEAS}
                </div>
              </div>
              <div className="rounded-xl bg-[#302C30] border border-[#4B4449] p-3 text-center">
                <div className="text-[9.5px] uppercase text-[#C8C1C1]">Keepers</div>
                <div className={`font-display text-xl font-black ${state.composition.wk >= XI_MIN_WICKETKEEPERS ? 'text-[#4ADE80]' : 'text-[#F5BD18]'}`}>
                  {state.composition.wk}/{XI_MIN_WICKETKEEPERS}+
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
              <div className="rounded-lg bg-[#211F21] border border-[#4B4449] py-1.5">BAT <strong className="text-white">{state.composition.bat}</strong></div>
              <div className="rounded-lg bg-[#211F21] border border-[#4B4449] py-1.5">BOWL <strong className="text-white">{state.composition.bowl}</strong></div>
              <div className="rounded-lg bg-[#211F21] border border-[#4B4449] py-1.5">AR <strong className="text-white">{state.composition.ar}</strong></div>
              <div className="rounded-lg bg-[#211F21] border border-[#4B4449] py-1.5">WK <strong className="text-white">{state.composition.wk}</strong></div>
            </div>

            <div className="flex-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18] mb-2">
                Your Squad ({state.squad.length}/{XI_SQUAD_SIZE})
              </div>
              {state.squad.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#4B4449] py-10 text-center text-xs text-[#716D65]">
                  Your picks will appear here as you draft.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                  {state.squad.map((item, idx) => (
                    <div key={item.player_id} className="rounded-xl border border-[#4B4449] bg-[#302C30] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-[#C8C1C1] w-4">{idx + 1}.</span>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{item.player.name}</div>
                          <div className="text-[10px] text-[#C8C1C1]">{formatRoleName(item.player.role)} · {item.player.country}</div>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#F5BD18] shrink-0">{formatCurrency(item.bought_for)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COMPLETED RESULTS */}
      {state && state.phase === 'completed' && state.assessment && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#F0782D]/55 bg-gradient-to-br from-[#302C30] via-[#3A3032] to-[#702326]/35 p-8 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-400/40 text-[#F5BD18] text-xs font-extrabold uppercase tracking-widest mb-2">
              Grade {state.assessment.grade} · {state.assessment.headline}
            </div>
            <h2 className="font-display text-5xl font-black text-white">
              {state.assessment.rating_breakdown.total_score} / 100
            </h2>
            <p className="text-sm text-[#C8C1C1] max-w-2xl mx-auto mt-2.5 leading-relaxed">
              {state.assessment.explanation}
            </p>
            {state.completion_note && (
              <p className="text-xs text-[#F5BD18] mt-2">{state.completion_note}</p>
            )}

            {!isShareView && (
              <div className="flex items-center justify-center gap-3 mt-5">
                {isAuthenticated ? (
                  <button
                    type="button"
                    disabled={saving || state.is_saved}
                    onClick={onSaveResult}
                    className="min-h-[46px] px-6 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[#4ADE80] font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {state.is_saved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                    <span>{state.is_saved ? 'Saved to Account' : saving ? 'Saving...' : 'Save Result'}</span>
                  </button>
                ) : (
                  <Link
                    href="/login?redirect=%2Frandom-draft"
                    className="min-h-[46px] px-6 rounded-full border border-[#F0782D]/45 bg-[#302C30] text-[#F5BD18] font-bold text-sm inline-flex items-center gap-2"
                  >
                    Log In to Save Draft
                  </Link>
                )}

                <button
                  type="button"
                  onClick={onRestart}
                  className="min-h-[46px] px-6 rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              </div>
            )}
          </div>

          <DraftResultShareCard state={state} />

          {/* 5-Pillar Score Bars */}
          <div className="grid grid-cols-5 gap-3">
            {[
              { label: 'Individual', val: state.assessment.rating_breakdown.individual_performance_score, max: 40 },
              { label: 'Batting', val: state.assessment.rating_breakdown.batting_strength_score, max: 20 },
              { label: 'Bowling', val: state.assessment.rating_breakdown.bowling_strength_score, max: 20 },
              { label: 'All-Rounders', val: state.assessment.rating_breakdown.allrounder_strength_score, max: 10 },
              { label: 'Balance', val: state.assessment.rating_breakdown.squad_balance_score, max: 10 },
            ].map((p) => (
              <div key={p.label} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-4 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">{p.label}</div>
                <div className="font-display text-2xl font-black text-[#F5BD18] mt-1">{p.val}/{p.max}</div>
                <div className="w-full h-1.5 rounded-full bg-[#211F21] mt-2 overflow-hidden">
                  <div className="h-full bg-[#F0782D]" style={{ width: `${Math.min(100, (p.val / p.max) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Final Squad Grid */}
          <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl font-black text-white">Completed XI ({state.squad.length})</h3>
              <span className="text-xs text-[#C8C1C1]">
                Spent <strong className="text-[#F5BD18]">{formatCurrency(state.total_spent)}</strong> · Remaining{' '}
                <strong className="text-[#4ADE80]">{formatCurrency(state.purse_remaining)}</strong> · Skips {state.skips_used}/{DRAFT_MAX_SKIPS}
              </span>
            </div>
            <div className="grid grid-cols-3 xl:grid-cols-4 gap-3">
              {state.squad.map((item) => (
                <div key={item.player_id} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3">
                  <div className="font-bold text-sm text-white truncate">{item.player.name}</div>
                  <div className="text-[11px] text-[#C8C1C1]">{formatRoleName(item.player.role)} · {item.player.country}</div>
                  <div className="flex items-center justify-between mt-1.5 text-xs">
                    <span className="font-mono text-[#C8C1C1]">Pts {item.player.player_points}</span>
                    <span className="font-mono font-bold text-[#F5BD18]">{formatCurrency(item.bought_for)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
