'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Gavel,
  Pause,
  Play,
  Shield,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  AlertCircle,
  SkipForward,
  Info,
} from 'lucide-react';
import { getSocket } from '@/lib/socket';
import { getAuthSession, setClientAuthState, clearClientAuthState } from '@/lib/auth-client';
import { formatCurrency, formatRoleName } from '@/shared/constants';
import {
  C14_BID_INCREMENTS,
  Challenge140PublicState,
} from '@/shared/challenge-14-0';
import {
  XI_MAX_OVERSEAS,
  XI_MIN_WICKETKEEPERS,
  XI_SQUAD_SIZE,
  computeMaxAffordableXiPrice,
  isPlayerOverseas,
  validateXiPlayerAddition,
} from '@/shared/ipl-xi-rules';
import { TEAM_COLOR_PALETTE } from '@/shared/team-validation';
import { PlayerPortrait } from '@/components/PlayerPortrait';
import { CircularTimerRing } from '@/components/CircularTimerRing';
import { ChallengeResultCard } from '@/components/modes/ChallengeResultCard';

export default function Challenge140RoomPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = (params?.code || '').toUpperCase();

  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState('');
  const [state, setState] = useState<Challenge140PublicState | null>(null);
  const [connected, setConnected] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bidToast, setBidToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [teamColorDraft, setTeamColorDraft] = useState(TEAM_COLOR_PALETTE[0]);
  const [activeResultTab, setActiveResultTab] = useState<'standings' | 'fixtures' | 'squads'>('standings');
  const [selectedSquadUserId, setSelectedSquadUserId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setBidToast(msg);
    setTimeout(() => setBidToast((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  // Auth check
  useEffect(() => {
    let active = true;
    getAuthSession()
      .then(({ ok, status, data }) => {
        if (!active) return;
        if (ok && data?.authenticated && data?.user) {
          setClientAuthState(data.user, data.socket_token);
          setUserId(data.user.id);
          setAuthReady(true);
        } else if ((ok && data?.authenticated === false) || status === 401) {
          clearClientAuthState();
          router.replace(`/login?redirect=${encodeURIComponent(`/challenge-14-0/${roomCode}`)}`);
        } else {
          setErrorMsg(data?.error || 'Unable to verify session.');
        }
      })
      .catch(() => {
        if (active) {
          router.replace(`/login?redirect=${encodeURIComponent(`/challenge-14-0/${roomCode}`)}`);
        }
      });

    return () => {
      active = false;
    };
  }, [roomCode, router]);

  // Socket.IO lifecycle (isolated `c14_*` events)
  useEffect(() => {
    if (!authReady || !roomCode) return;
    const socket = getSocket() as any;

    const handleConnect = () => {
      setConnected(true);
      socket.emit('c14_join', { room_code: roomCode });
    };
    const handleDisconnect = () => setConnected(false);
    const handleStateSync = (nextState: Challenge140PublicState) => {
      setState(nextState);
      setErrorMsg(null);
      if (nextState.phase === 'completed' && nextState.leaderboard.length > 0) {
        setSelectedSquadUserId((prev) => prev || nextState.leaderboard[0].user_id);
      }
    };
    const handleBidRejected = (payload: { reason?: string }) => {
      showToast(payload?.reason || 'Bid rejected.');
    };
    const handleError = (payload: { message?: string }) => {
      setErrorMsg(payload?.message || 'Unexpected room error.');
    };
    const handleSold = (payload: { player: { name: string }; winner: { team_name: string }; amount: number }) => {
      showToast(`SOLD: ${payload.player.name} to ${payload.winner.team_name} for ${formatCurrency(payload.amount)}`);
    };
    const handleUnsold = (payload: { player: { name: string } }) => {
      showToast(`UNSOLD: ${payload.player.name}`);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('c14_state_sync', handleStateSync);
    socket.on('c14_tournament_results', handleStateSync);
    socket.on('c14_bid_rejected', handleBidRejected);
    socket.on('c14_player_sold', handleSold);
    socket.on('c14_player_unsold', handleUnsold);
    socket.on('c14_error', handleError);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('c14_state_sync', handleStateSync);
      socket.off('c14_tournament_results', handleStateSync);
      socket.off('c14_bid_rejected', handleBidRejected);
      socket.off('c14_player_sold', handleSold);
      socket.off('c14_player_unsold', handleUnsold);
      socket.off('c14_error', handleError);
    };
  }, [authReady, roomCode, showToast]);

  const me = useMemo(
    () => state?.participants.find((p) => p.user_id === userId) || null,
    [state, userId]
  );

  useEffect(() => {
    if (me && !teamNameDraft) {
      setTeamNameDraft(me.team_name);
      setTeamColorDraft(me.team_color);
    }
  }, [me, teamNameDraft]);

  const emitAction = (event: string, payload: Record<string, any> = {}) => {
    const socket = getSocket() as any;
    socket.emit(event, { room_code: roomCode, ...payload });
  };

  const handleCopyCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(roomCode).catch(() => {});
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const isHost = Boolean(state && state.host_user_id === userId);
  const currentPlayer = state?.current_player || null;
  const maxAffordable =
    me && currentPlayer ? computeMaxAffordableXiPrice(me.squad, me.purse_remaining, currentPlayer) : 0;
  const openingPrice = currentPlayer?.base_price || 0;
  const hasBid = Boolean(state?.current_bidder_id && (state?.current_bid || 0) > 0);
  const leadingParticipant = state?.participants.find((p) => p.user_id === state.current_bidder_id) || null;

  if (!authReady || (!state && !errorMsg)) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 px-4">
        <div className="w-10 h-10 rounded-full border-2 border-[#F0782D] border-t-transparent animate-spin" />
        <p className="text-xs text-[#C8C1C1]">Connecting to 14-0 room {roomCode}...</p>
      </div>
    );
  }

  if (errorMsg && !state) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-500/40 bg-[#302C30] p-6">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-black text-white">Unable to Open Room</h1>
          <p className="text-sm text-red-200/90 mt-2">{errorMsg}</p>
          <Link
            href="/challenge-14-0"
            className="inline-flex items-center gap-2 mt-5 px-6 min-h-[44px] rounded-full bg-[#F0782D] text-white font-bold text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to 14-0 Hub</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!state) return null;

  const myLeaderboardEntry = state.leaderboard.find((e) => e.user_id === userId) || null;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
      {/* Top Room Header */}
      <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-3.5 sm:p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/challenge-14-0"
            aria-label="Back to 14-0 Hub"
            className="w-10 h-10 rounded-xl border border-[#4B4449] bg-[#211F21] hover:border-[#F0782D]/60 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#F5BD18]">
                14-0 Challenge
              </span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#211F21] text-white">
                {state.phase}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-white truncate">
              {state.config.room_name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[40px] px-3 rounded-xl border border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18] font-mono text-xs font-black tracking-widest flex items-center gap-1.5 cursor-pointer"
          >
            <span>{roomCode}</span>
            {copiedCode ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-bold ${
              connected
                ? 'border-emerald-500/35 bg-emerald-500/10 text-[#4ADE80]'
                : 'border-red-500/40 bg-red-500/15 text-red-300'
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{connected ? 'Live' : 'Reconnecting'}</span>
          </span>
        </div>
      </div>

      {/* Transient Toast / Error */}
      {(bidToast || errorMsg) && (
        <div
          className={`mb-4 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            errorMsg
              ? 'border-red-500/40 bg-red-950/40 text-red-200'
              : 'border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18]'
          }`}
        >
          <Info className="w-4 h-4 shrink-0" />
          <span>{errorMsg || bidToast}</span>
        </div>
      )}

      {/* ====================================================================
          PHASE: LOBBY
         ==================================================================== */}
      {state.phase === 'lobby' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Participants Grid */}
          <div className="lg:col-span-2 rounded-2xl border border-[#4B4449] bg-[#302C30] p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-2xl font-black text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-[#F5BD18]" />
                <span>Joined Teams ({state.participants.length}/{state.config.max_participants})</span>
              </h2>
              <span className="text-xs text-[#C8C1C1]">
                Equal Purse: <strong className="text-[#F5BD18]">{formatCurrency(state.config.starting_purse)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.participants.map((p) => (
                <div
                  key={p.user_id}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                    p.user_id === userId
                      ? 'border-[#F0782D]/50 bg-[#302C30]'
                      : 'border-[#4B4449] bg-[#302C30]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center font-display font-black text-xs text-black shrink-0"
                      style={{ backgroundColor: p.team_color }}
                    >
                      {p.team_short_code}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">
                        {p.team_name} {p.is_host && <span className="text-[10px] text-[#F5BD18] ml-1">HOST</span>}
                      </div>
                      <div className="text-[11px] text-[#C8C1C1] truncate">
                        {p.display_name} · {formatCurrency(p.purse_remaining)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-1 rounded-full shrink-0 ${
                      p.is_ready
                        ? 'bg-emerald-500/15 text-[#4ADE80] border border-emerald-400/35'
                        : 'bg-[#211F21] text-[#C8C1C1] border border-[#4B4449]'
                    }`}
                  >
                    {p.is_ready ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              ))}
            </div>

            {state.participants.length < 2 && (
              <div className="mt-4 rounded-xl border border-dashed border-[#F0782D]/40 bg-[#F0782D]/[0.04] p-4 text-center text-xs text-[#C8C1C1]">
                Share room code <strong className="font-mono text-[#F5BD18]">{roomCode}</strong> with friends. At least 2 participants are needed to start.
              </div>
            )}
          </div>

          {/* Your Team + Host Start Control */}
          <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-5 flex flex-col gap-4">
            <h2 className="font-display text-2xl font-black text-white">Your Franchise</h2>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1">
                Team Name
              </label>
              <input
                type="text"
                value={teamNameDraft}
                onChange={(e) => setTeamNameDraft(e.target.value)}
                maxLength={30}
                className="w-full h-11 rounded-xl bg-[#302C30] border border-[#4B4449] focus:border-[#F0782D] focus:outline-none px-3 text-sm text-white"
              />
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Team Color
              </span>
              <div className="flex flex-wrap gap-2">
                {TEAM_COLOR_PALETTE.slice(0, 8).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTeamColorDraft(c)}
                    aria-label={`Select color ${c}`}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                      teamColorDraft === c ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => emitAction('c14_set_team', { team_name: teamNameDraft, team_color: teamColorDraft })}
              className="w-full min-h-[44px] rounded-full border border-[#F0782D]/45 bg-[#302C30] hover:bg-[#302C30] text-[#F5BD18] font-bold text-xs cursor-pointer"
            >
              Save Team Identity
            </button>

            {me && !isHost && (
              <button
                type="button"
                onClick={() => emitAction('c14_ready', { is_ready: !me.is_ready })}
                className={`w-full min-h-[46px] rounded-full font-extrabold text-sm cursor-pointer transition-all ${
                  me.is_ready
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-[#4ADE80]'
                    : 'bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white'
                }`}
              >
                {me.is_ready ? 'Ready ✓ (Tap to Unready)' : 'Mark as Ready'}
              </button>
            )}

            {isHost && (
              <button
                type="button"
                disabled={state.participants.length < 2}
                onClick={() => emitAction('c14_start')}
                className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
              >
                <Gavel className="w-4 h-4" />
                <span>Start 14-0 Auction</span>
              </button>
            )}

            <div className="pt-3 border-t border-[#4B4449] text-[11px] text-[#C8C1C1] space-y-1">
              <div>Pool: 274 canonical IPL players</div>
              <div>Rules: 11 players · Max 4 OS · Min 1 WK</div>
              <div>Timer: {state.config.timer_seconds}s per bid</div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PHASE: LIVE AUCTION (BIDDING / PAUSED / SOLD / UNSOLD / SIMULATING)
         ==================================================================== */}
      {['bidding', 'paused', 'sold', 'unsold', 'simulating'].includes(state.phase) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Center Player Spotlight & Bidding Controls */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div className="rounded-2xl border border-[#F0782D]/40 bg-[#302C30] p-4 sm:p-6">
              {currentPlayer ? (
                <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-5 items-center">
                  <div className="mx-auto sm:mx-0 w-40 sm:w-full">
                    <PlayerPortrait player={currentPlayer} aspectRatio="4/5" priority />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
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
                            {isPlayerOverseas(currentPlayer) ? `Overseas · ${currentPlayer.country}` : 'India'}
                          </span>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#211F21] text-white">
                            Rating {currentPlayer.player_points}
                          </span>
                        </div>
                        <h2 className="font-display text-3xl sm:text-4xl font-black text-white leading-tight">
                          {currentPlayer.name}
                        </h2>
                        <p className="text-xs text-[#C8C1C1] mt-1">
                          Base Price: <strong className="text-white">{formatCurrency(openingPrice)}</strong>
                          {currentPlayer.team ? ` · ${currentPlayer.team}` : ''}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <CircularTimerRing
                          timerSeconds={state.config.timer_seconds}
                          timerEndsAt={state.timer_ends_at}
                          serverTime={state.server_time}
                          pauseRemainingMs={state.pause_remaining_ms}
                          isPaused={state.is_paused}
                          size={72}
                        />
                      </div>
                    </div>

                    {/* Current Bid Banner */}
                    <div className="mt-4 rounded-xl border border-[#F0782D]/35 bg-[#302C30] p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">
                          {hasBid ? 'Current Highest Bid' : 'Opening Bid'}
                        </div>
                        <div className="font-display text-2xl sm:text-3xl font-black text-[#F5BD18]">
                          {formatCurrency(hasBid ? state.current_bid : openingPrice)}
                        </div>
                      </div>
                      <div className="text-right min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Leader</div>
                        <div className="text-sm font-extrabold text-white truncate">
                          {leadingParticipant ? leadingParticipant.team_name : 'No bids yet'}
                        </div>
                      </div>
                    </div>

                    {/* Bid Buttons */}
                    <div className="mt-4 flex flex-col gap-2.5">
                      {!hasBid ? (
                        <button
                          type="button"
                          disabled={
                            !me ||
                            state.phase !== 'bidding' ||
                            state.is_paused ||
                            !validateXiPlayerAddition(me.squad, me.purse_remaining, currentPlayer, openingPrice).valid
                          }
                          onClick={() => emitAction('c14_bid', { amount: openingPrice, is_explicit: true })}
                          className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm cursor-pointer disabled:opacity-40"
                        >
                          Open Bid at {formatCurrency(openingPrice)}
                        </button>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {C14_BID_INCREMENTS.map((inc) => {
                            const target = state.current_bid + inc.amount;
                            const valid = Boolean(
                              me &&
                                state.phase === 'bidding' &&
                                !state.is_paused &&
                                state.current_bidder_id !== userId &&
                                !me.has_passed_current &&
                                validateXiPlayerAddition(me.squad, me.purse_remaining, currentPlayer, target).valid
                            );
                            return (
                              <button
                                key={inc.amount}
                                type="button"
                                disabled={!valid}
                                onClick={() => emitAction('c14_bid', { increment: inc.amount })}
                                className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-xs sm:text-sm cursor-pointer disabled:opacity-35"
                              >
                                <div>{inc.label}</div>
                                <div className="text-[10px] opacity-80">{formatCurrency(target)}</div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            !me ||
                            state.phase !== 'bidding' ||
                            state.current_bidder_id === userId ||
                            me.has_passed_current
                          }
                          onClick={() => emitAction('c14_pass')}
                          className="flex-1 min-h-[44px] rounded-full border border-[#4B4449] bg-[#211F21] hover:bg-[#302C30]/[0.09] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          <span>{me?.has_passed_current ? 'Passed' : 'Pass Player'}</span>
                        </button>

                        {isHost && (
                          <button
                            type="button"
                            onClick={() => emitAction(state.is_paused ? 'c14_resume' : 'c14_pause')}
                            className="min-h-[44px] px-4 rounded-full border border-[#F0782D]/40 bg-[#302C30] text-[#F5BD18] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            {state.is_paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                            <span>{state.is_paused ? 'Resume' : 'Pause'}</span>
                          </button>
                        )}
                      </div>

                      {me && (
                        <div className="text-[11px] text-[#C8C1C1] flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span>
                            Your Purse: <strong className="text-[#4ADE80]">{formatCurrency(me.purse_remaining)}</strong>
                          </span>
                          <span>
                            Max Legal Bid: <strong className="text-[#F5BD18]">{formatCurrency(maxAffordable)}</strong>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center">
                  <div className="w-9 h-9 rounded-full border-2 border-[#F0782D] border-t-transparent animate-spin mx-auto mb-3" />
                  <p className="text-sm text-white font-bold">
                    {state.phase === 'simulating' ? 'Simulating 14-match tournament...' : 'Preparing next player...'}
                  </p>
                </div>
              )}
            </div>

            {/* Pool Stats + Recent Activity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18] mb-2.5">
                  Recent Bids
                </h3>
                {state.bids.length === 0 ? (
                  <p className="text-xs text-[#716D65]">No bids placed on this player yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {state.bids.map((b) => (
                      <div key={b.id} className="flex items-center justify-between text-xs py-1 border-b border-[#4B4449] last:border-0">
                        <span className="font-bold text-white truncate">
                          <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: b.team_color }} />
                          {b.team_name}
                        </span>
                        <span className="font-mono font-bold text-[#F5BD18]">{formatCurrency(b.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F5BD18] mb-2.5">
                  Auction Feed
                </h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {state.recent_events.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="text-[11px] text-[#C8C1C1] leading-snug">
                      {ev.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Sidebar: All Teams Progress */}
          <div className="lg:col-span-4 rounded-2xl border border-[#4B4449] bg-[#302C30] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-xl font-black text-white">Franchises</h3>
              <span className="text-[10px] font-mono text-[#C8C1C1]">
                Sold {state.sold_count} · Pool {state.remaining_pool_count}
              </span>
            </div>

            <div className="space-y-2.5">
              {state.participants.map((p) => (
                <div
                  key={p.user_id}
                  className={`rounded-xl border p-3 ${
                    p.user_id === state.current_bidder_id
                      ? 'border-[#F0782D] bg-[#302C30]'
                      : 'border-[#4B4449] bg-[#302C30]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: p.team_color }}
                      />
                      <span className="font-bold text-xs text-white truncate">
                        {p.team_name} {!p.is_connected && <span className="text-red-400">(offline)</span>}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#4ADE80]">
                      {formatCurrency(p.purse_remaining)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#C8C1C1] mt-1.5">
                    <span>XI: {p.composition.total}/{XI_SQUAD_SIZE}</span>
                    <span>OS: {p.composition.overseas}/{XI_MAX_OVERSEAS}</span>
                    <span className={p.composition.wk >= XI_MIN_WICKETKEEPERS ? 'text-[#4ADE80]' : 'text-[#F5BD18]'}>
                      WK: {p.composition.wk}/{XI_MIN_WICKETKEEPERS}+
                    </span>
                    {p.has_passed_current && <span className="text-red-300">Passed</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PHASE: COMPLETED (LEADERBOARD, FIXTURES, SHARE CARD)
         ==================================================================== */}
      {state.phase === 'completed' && state.leaderboard.length > 0 && (
        <div className="space-y-5">
          {/* Champion Hero */}
          <div className="rounded-2xl border border-[#F0782D]/55 bg-gradient-to-br from-[#302C30] via-[#282528] to-[#211F21] p-6 sm:p-8 text-center shadow-2xl">
            <Trophy className="w-10 h-10 text-[#F5BD18] mx-auto mb-2" />
            <div className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-[#F5BD18]">
              14-0 Auction Challenge Champion
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-black text-white mt-1">
              {state.leaderboard[0].team_name}
            </h2>
            <p className="text-xs sm:text-sm text-[#C8C1C1] mt-2">
              {state.leaderboard[0].wins} Wins – {state.leaderboard[0].losses} Losses · Team Rating{' '}
              <strong className="text-[#F5BD18]">{state.leaderboard[0].team_score}/100</strong> · Purse Left{' '}
              <strong className="text-[#4ADE80]">{formatCurrency(state.leaderboard[0].purse_remaining)}</strong>
            </p>
            {state.simulation_seed && (
              <p className="font-mono text-[10px] text-[#716D65] mt-2">
                Reproducible Seed: {state.simulation_seed}
              </p>
            )}
          </div>

          {/* Shareable Result Card */}
          {state.share_payload && (
            <ChallengeResultCard
              sharePayload={state.share_payload}
              myEntry={myLeaderboardEntry}
            />
          )}

          {/* Results Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: 'standings', label: 'Leaderboard' },
              { id: 'fixtures', label: `14-Match Log (${state.fixtures.length})` },
              { id: 'squads', label: 'Completed XIs' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveResultTab(tab.id as any)}
                className={`min-h-[42px] px-4 rounded-full text-xs font-extrabold whitespace-nowrap cursor-pointer transition-all ${
                  activeResultTab === tab.id
                    ? 'bg-[#F0782D] text-white'
                    : 'bg-[#302C30] border border-[#4B4449] text-[#C8C1C1] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeResultTab === 'standings' && (
            <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] overflow-x-auto">
              <table className="w-full text-left min-w-[640px]">
                <thead className="border-b border-[#4B4449] text-[10px] uppercase tracking-wider text-[#C8C1C1]">
                  <tr>
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-4">Team</th>
                    <th className="py-3 px-4">Manager</th>
                    <th className="py-3 px-4 text-center">P</th>
                    <th className="py-3 px-4 text-center">W</th>
                    <th className="py-3 px-4 text-center">L</th>
                    <th className="py-3 px-4 text-center">Score</th>
                    <th className="py-3 px-4 text-right">Purse Left</th>
                  </tr>
                </thead>
                <tbody>
                  {state.leaderboard.map((row) => (
                    <tr
                      key={row.user_id}
                      className={`border-b border-[#4B4449] last:border-0 text-sm ${
                        row.user_id === userId ? 'bg-[#F0782D]/[0.07]' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-display text-lg font-black text-[#F5BD18]">
                        #{row.rank}
                      </td>
                      <td className="py-3 px-4 font-bold text-white">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full mr-2"
                          style={{ backgroundColor: row.team_color }}
                        />
                        {row.team_name}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#C8C1C1]">{row.display_name}</td>
                      <td className="py-3 px-4 text-center font-mono text-xs">{row.matches_played}</td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-[#4ADE80]">{row.wins}</td>
                      <td className="py-3 px-4 text-center font-mono text-red-300">{row.losses}</td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-[#F5BD18]">{row.team_score}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#C8C1C1]">
                        {formatCurrency(row.purse_remaining)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeResultTab === 'fixtures' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.fixtures.map((f) => {
                const aWon = f.winner_user_id === f.team_a_user_id;
                return (
                  <div
                    key={f.match_number}
                    className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-[10px] text-[#C8C1C1] mb-1.5">
                      <span>Match #{f.match_number}</span>
                      <span>Win Prob: {Math.round(f.team_a_win_prob * 100)}% / {Math.round((1 - f.team_a_win_prob) * 100)}%</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-bold text-sm">
                      <span className={aWon ? 'text-[#4ADE80]' : 'text-[#C8C1C1]'}>{f.team_a_code} ({f.team_a_rating})</span>
                      <span className="text-[10px] text-[#716D65]">vs</span>
                      <span className={!aWon ? 'text-[#4ADE80]' : 'text-[#C8C1C1]'}>{f.team_b_code} ({f.team_b_rating})</span>
                    </div>
                    <div className="text-[11px] text-[#F5BD18] mt-1">
                      {(aWon ? f.team_a_name : f.team_b_name)} — {f.margin_summary}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeResultTab === 'squads' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {state.leaderboard.map((row) => (
                  <button
                    key={row.user_id}
                    type="button"
                    onClick={() => setSelectedSquadUserId(row.user_id)}
                    className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold border cursor-pointer ${
                      selectedSquadUserId === row.user_id
                        ? 'border-[#F0782D] bg-[#F0782D]/12 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1]'
                    }`}
                  >
                    #{row.rank} {row.team_short_code}
                  </button>
                ))}
              </div>

              {(() => {
                const selected = state.leaderboard.find((r) => r.user_id === selectedSquadUserId) || state.leaderboard[0];
                return (
                  <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <h3 className="font-display text-2xl font-black text-white">{selected.team_name}</h3>
                        <p className="text-xs text-[#C8C1C1]">
                          Rating {selected.team_score}/100 · OS {selected.rating_breakdown.composition.overseas}/4 · WK {selected.rating_breakdown.composition.wk}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4ADE80]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{selected.squad.length} Players</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {selected.squad.map((item) => (
                        <div key={item.player_id} className="rounded-xl border border-[#4B4449] bg-[#302C30] p-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-white truncate">{item.player.name}</div>
                            <div className="text-[10px] text-[#C8C1C1]">
                              {formatRoleName(item.player.role)} · {item.player.country}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#F5BD18] shrink-0">
                            {formatCurrency(item.bought_for)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          <div className="flex justify-center pt-2">
            <Link
              href="/challenge-14-0"
              className="min-h-[46px] px-7 rounded-full border border-[#F0782D]/45 bg-[#302C30] text-[#F5BD18] font-bold text-sm inline-flex items-center gap-2"
            >
              <Shield className="w-4 h-4" />
              <span>Play Another 14-0 Challenge</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
