'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Save,
  Shuffle,
  SkipForward,
  Trophy,
  AlertCircle,
  Info,
} from 'lucide-react';
import { formatCurrency, formatRoleName } from '@/shared/constants';
import { DRAFT_MAX_SKIPS, DRAFT_PURSE_PRESETS } from '@/shared/random-draft';
import { XI_MAX_OVERSEAS, XI_MIN_WICKETKEEPERS, XI_SQUAD_SIZE } from '@/shared/ipl-xi-rules';
import { PlayerPortrait } from '@/components/PlayerPortrait';
import { DraftResultShareCard } from './DraftResultShareCard';
import type { RandomDraftViewProps } from './random-draft-view-types';

/**
 * Independently composed Mobile Experience (`lg:hidden`) for Random Pick Draft.
 * Optimized for 393px phones: large hero player reveal card, 44px+ PICK/SKIP
 * controls, compact purse/squad/skip pills, zero horizontal scroll.
 */
export const RandomDraftMobileView: React.FC<RandomDraftViewProps> = ({
  isAuthenticated,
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
  const [showSquadDrawer, setShowSquadDrawer] = useState(false);
  const offer = state?.current_offer || null;

  return (
    <div className="lg:hidden w-full px-3.5 pt-3 pb-28 overflow-x-hidden">
      {/* Compact App Bar */}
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
            <div className="text-[9.5px] font-extrabold uppercase tracking-[0.18em] text-[#F5BD18] flex items-center gap-1">
              <Shuffle className="w-3 h-3" />
              <span>Random Draft</span>
            </div>
            <div className="font-display text-lg font-black text-white truncate leading-tight">
              {state ? state.config.team_name : 'Blind-Draw XI'}
            </div>
          </div>
        </div>

        {state && (
          <button
            type="button"
            onClick={onRestart}
            className="min-h-[40px] px-3 rounded-xl border border-[#4B4449] bg-[#302C30] text-[11px] font-bold text-white flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        )}
      </div>

      {(errorMsg || toastMsg) && (
        <div
          className={`mb-3 rounded-xl border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            errorMsg
              ? 'border-red-500/40 bg-red-950/35 text-red-200'
              : 'border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18]'
          }`}
        >
          {errorMsg ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
          <span>{errorMsg || toastMsg}</span>
        </div>
      )}

      {/* SETUP */}
      {!state && (
        <div className="space-y-3.5">
          <div className="rounded-2xl border border-orange-400/35 bg-[#302C30] p-4 space-y-4">
            <p className="text-xs text-[#C8C1C1] leading-relaxed">
              Reveal one random eligible IPL player at a time at a fixed price. Pick 11 players (max 4 OS, min 1 WK). You get <strong className="text-[#F5BD18]">3 skips</strong> total.
            </p>

            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Team Name
              </label>
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                maxLength={30}
                className="w-full h-11 rounded-xl bg-[#302C30] border border-[#4B4449] px-3 text-sm text-white"
              />
            </div>

            <div>
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Starting Purse
              </span>
              <div className="grid grid-cols-2 gap-2">
                {DRAFT_PURSE_PRESETS.map((p) => (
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

            <button
              type="button"
              disabled={loading}
              onClick={onStart}
              className="w-full min-h-[50px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Shuffle className="w-4 h-4" />
              <span>{loading ? 'Drawing...' : 'Start Random Pick Draft'}</span>
            </button>
          </div>

          {isAuthenticated && savedDrafts.length > 0 && (
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-3.5 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18]">Saved Drafts</div>
              {savedDrafts.slice(0, 4).map((d) => (
                <button
                  key={d.session_id}
                  type="button"
                  onClick={() => onResumeSaved(d.session_id)}
                  className="w-full text-left rounded-xl border border-[#4B4449] bg-[#302C30] p-3 flex items-center justify-between"
                >
                  <span className="text-xs font-bold text-white truncate">{d.team_name}</span>
                  <span className="text-[11px] font-mono text-[#F5BD18]">
                    {d.score !== null ? `${d.score}/100` : d.phase}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACTIVE DRAFT */}
      {state && state.phase === 'active' && offer && (
        <div className="space-y-3">
          {/* Compact Status Pills */}
          <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#302C30] border border-[#4B4449] p-2 text-center">
            <div>
              <div className="text-[9px] text-[#C8C1C1] uppercase">Purse</div>
              <div className="font-mono text-xs font-black text-[#4ADE80]">{formatCurrency(state.purse_remaining)}</div>
            </div>
            <div>
              <div className="text-[9px] text-[#C8C1C1] uppercase">XI</div>
              <div className="font-mono text-xs font-black text-white">{state.composition.total}/{XI_SQUAD_SIZE}</div>
            </div>
            <div>
              <div className="text-[9px] text-[#C8C1C1] uppercase">OS/WK</div>
              <div className="font-mono text-xs font-black text-[#C084FC]">{state.composition.overseas}/4 · {state.composition.wk}</div>
            </div>
            <div>
              <div className="text-[9px] text-[#C8C1C1] uppercase">Skips</div>
              <div className="font-mono text-xs font-black text-[#F5BD18]">{state.skips_remaining}/{DRAFT_MAX_SKIPS}</div>
            </div>
          </div>

          {/* Large Mobile Reveal Card */}
          <div className="rounded-2xl border border-orange-400/40 bg-[#302C30] p-4 flex flex-col items-center text-center">
            <div className="w-36 mb-3">
              <PlayerPortrait player={offer.player} aspectRatio="4/5" priority />
            </div>

            <div className="flex flex-wrap justify-center gap-1.5 mb-1.5">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#F0782D]/12 text-[#F5BD18]">
                {formatRoleName(offer.player.role)}
              </span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#302C30]/10 text-white">
                {offer.is_overseas ? `OS · ${offer.player.country}` : 'India'} · Pts {offer.rating}
              </span>
            </div>

            <h2 className="font-display text-3xl font-black text-white leading-tight">
              {offer.player.name}
            </h2>
            <p className="text-[11px] text-[#C8C1C1] mt-0.5">
              Base {formatCurrency(offer.player.base_price)}
            </p>

            <div className="w-full rounded-xl border border-[#F0782D]/40 bg-[#302C30] p-3 mt-3">
              <div className="text-[9.5px] uppercase tracking-[0.2em] text-[#F5BD18] font-bold">
                Fixed Draft Price
              </div>
              <div className="font-display text-3xl font-black text-[#F5BD18] leading-tight">
                {formatCurrency(offer.fixed_price)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 w-full mt-3.5">
              <button
                type="button"
                disabled={acting}
                onClick={onPick}
                className="min-h-[52px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{acting ? 'Picking...' : 'PICK'}</span>
              </button>

              <button
                type="button"
                disabled={acting || state.skips_remaining <= 0}
                onClick={onSkip}
                className="min-h-[52px] rounded-full border border-orange-400/50 bg-orange-500/12 text-[#F5BD18] font-extrabold text-sm flex items-center justify-center gap-1.5 disabled:opacity-35"
              >
                <SkipForward className="w-4 h-4" />
                <span>{state.skips_remaining > 0 ? `SKIP (${state.skips_remaining})` : '0 SKIPS'}</span>
              </button>
            </div>
          </div>

          {/* Expandable Squad Drawer */}
          <button
            type="button"
            onClick={() => setShowSquadDrawer((v) => !v)}
            className="w-full min-h-[44px] rounded-xl border border-[#4B4449] bg-[#302C30] px-4 text-xs font-bold text-white flex items-center justify-between"
          >
            <span>My Squad ({state.squad.length}/{XI_SQUAD_SIZE}) · WK {state.composition.wk}/{XI_MIN_WICKETKEEPERS}+</span>
            <span className="text-[#F5BD18]">{showSquadDrawer ? 'Hide' : 'View'}</span>
          </button>

          {showSquadDrawer && (
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-3 space-y-1.5">
              {state.squad.length === 0 ? (
                <p className="text-xs text-[#716D65] text-center py-2">No picks yet.</p>
              ) : (
                state.squad.map((item) => (
                  <div key={item.player_id} className="flex items-center justify-between text-xs border-b border-white/5 pb-1.5 last:border-0">
                    <span className="text-white truncate">{item.player.name}</span>
                    <span className="font-mono text-[#F5BD18] shrink-0">{formatCurrency(item.bought_for)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* COMPLETED */}
      {state && state.phase === 'completed' && state.assessment && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#F0782D]/50 bg-gradient-to-br from-[#302C30] to-[#702326]/30 p-5 text-center">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F5BD18]">
              Grade {state.assessment.grade} · {state.assessment.headline}
            </div>
            <div className="font-display text-4xl font-black text-white mt-0.5">
              {state.assessment.rating_breakdown.total_score}/100
            </div>
            <p className="text-[11.5px] text-[#C8C1C1] mt-2 leading-snug">{state.assessment.explanation}</p>

            {!isShareView && (
              <div className="flex flex-col gap-2 mt-4">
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
                    href="/login?redirect=%2Frandom-draft"
                    className="w-full min-h-[46px] rounded-full border border-[#F0782D]/45 bg-[#302C30] text-[#F5BD18] font-bold text-sm flex items-center justify-center"
                  >
                    Log In to Save Draft
                  </Link>
                )}
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm"
                >
                  Play Again
                </button>
              </div>
            )}
          </div>

          <DraftResultShareCard state={state} />

          <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-4 space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18]">
              Final XI ({state.squad.length}) · Spent {formatCurrency(state.total_spent)}
            </div>
            {state.squad.map((item) => (
              <div key={item.player_id} className="flex items-center justify-between text-xs border-b border-white/5 pb-1.5 last:border-0">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{item.player.name}</div>
                  <div className="text-[10px] text-[#C8C1C1]">{formatRoleName(item.player.role)} · {item.player.country}</div>
                </div>
                <span className="font-mono font-bold text-[#F5BD18] shrink-0">{formatCurrency(item.bought_for)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
