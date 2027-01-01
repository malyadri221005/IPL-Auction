'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { apiFetch } from '@/lib/api';
import { getSocketUrl } from '@/lib/socket';
import { getAuthSession, setClientAuthState } from '@/lib/auth-client';
import { TEAM_COLOR_PALETTE } from '@/shared/team-validation';
import {
  AI_DEFAULT_BOTS,
  AI_DEFAULT_TIMER_SECONDS,
  AiAuctionPublicState,
  AiBotMixMode,
} from '@/shared/ai-auction';
import { XI_DEFAULT_PURSE } from '@/shared/ipl-xi-rules';
import { AiAuctionDesktopView } from '@/components/modes/AiAuctionDesktopView';
import { AiAuctionMobileView } from '@/components/modes/AiAuctionMobileView';
import type { SavedAiSessionSummary } from '@/components/modes/ai-auction-view-types';

const STORAGE_KEY = 'ai_auction_last_session';

function AiAuctionContent() {
  const searchParams = useSearchParams();
  const shareToken = searchParams?.get('share') || '';

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userName, setUserName] = useState('');
  const [teamName, setTeamName] = useState('My Strikers XI');
  const [teamColor, setTeamColor] = useState(TEAM_COLOR_PALETTE[0]);
  const [botCount, setBotCount] = useState(AI_DEFAULT_BOTS);
  const [startingPurse, setStartingPurse] = useState<number>(XI_DEFAULT_PURSE);
  const [timerSeconds, setTimerSeconds] = useState(AI_DEFAULT_TIMER_SECONDS);
  const [botMix, setBotMix] = useState<AiBotMixMode>('MIXED');

  const [state, setState] = useState<AiAuctionPublicState | null>(null);
  const [accessToken, setAccessToken] = useState<string>('');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<SavedAiSessionSummary[]>([]);

  const socketRef = useRef<Socket | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  // Optional auth check (guests play immediately — NO login redirect!)
  useEffect(() => {
    let active = true;
    getAuthSession()
      .then(async ({ ok, data }) => {
        if (!active) return;
        if (ok && data?.authenticated && data?.user) {
          setClientAuthState(data.user, data.socket_token);
          setIsAuthenticated(true);
          setUserName(data.user.name);
          const listRes = await apiFetch<{ sessions: SavedAiSessionSummary[] }>('/api/ai-auction');
          if (active && listRes.ok && Array.isArray(listRes.data?.sessions)) {
            setSavedSessions(listRes.data.sessions);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Read-only shared result link
  useEffect(() => {
    if (!shareToken) return;
    let active = true;
    apiFetch<{ state: AiAuctionPublicState }>(`/api/ai-auction/${encodeURIComponent(shareToken)}`)
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data?.state) {
          setState(res.data.state);
        } else {
          setErrorMsg(res.error || 'Shared AI Auction result not found.');
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Could not load shared result.');
      });
    return () => {
      active = false;
    };
  }, [shareToken]);

  const connectSessionSocket = useCallback(
    (sessionId: string, tokenForGuest: string) => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }

      const authToken = typeof window !== 'undefined' ? localStorage.getItem('ipl_session_token') || '' : '';
      const socket = io(`${getSocketUrl()}/ai-auction`, {
        transports: ['websocket', 'polling'],
        withCredentials: true,
        auth: {
          ...(authToken ? { token: authToken } : {}),
          guest_token: tokenForGuest,
        },
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        setConnected(true);
        socket.emit('ai_join', { session_id: sessionId, access_token: tokenForGuest });
      });
      socket.on('disconnect', () => setConnected(false));
      socket.on('ai_state_sync', (nextState: AiAuctionPublicState) => {
        setState(nextState);
        setErrorMsg(null);
      });
      socket.on('ai_completed', (nextState: AiAuctionPublicState) => setState(nextState));
      socket.on('ai_bid_rejected', (payload: { reason?: string }) => {
        showToast(payload?.reason || 'Bid rejected.');
      });
      socket.on('ai_player_sold', (p: { player: { name: string }; winner: { short_code: string }; amount: number }) => {
        showToast(`SOLD: ${p.player.name} → ${p.winner.short_code}`);
      });
      socket.on('ai_player_unsold', (p: { player: { name: string } }) => {
        showToast(`UNSOLD: ${p.player.name}`);
      });
      socket.on('ai_error', (p: { message?: string }) => {
        setErrorMsg(p?.message || 'AI Auction error.');
      });
    },
    [showToast]
  );

  // Restore last active guest/user session on refresh
  useEffect(() => {
    if (shareToken) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed?.session_id) return;
      apiFetch<{ state: AiAuctionPublicState }>(`/api/ai-auction/${encodeURIComponent(parsed.session_id)}`, {
        headers: parsed.access_token ? { 'x-ai-guest-token': parsed.access_token } : {},
      })
        .then((res) => {
          if (res.ok && res.data?.state) {
            setAccessToken(parsed.access_token || '');
            setState(res.data.state);
            connectSessionSocket(res.data.state.session_id, parsed.access_token || '');
          } else {
            localStorage.removeItem(STORAGE_KEY);
          }
        })
        .catch(() => {});
    } catch {}
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [connectSessionSocket, shareToken]);

  const handleCreateAndStart = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        session_id: string;
        access_token: string;
        state: AiAuctionPublicState;
      }>('/api/ai-auction', {
        method: 'POST',
        body: JSON.stringify({
          human_team_name: teamName.trim() || 'My Strikers XI',
          human_team_color: teamColor,
          bot_count: botCount,
          starting_purse: startingPurse,
          timer_seconds: timerSeconds,
          bot_mix: botMix,
        }),
      });
      if (!res.ok || !res.data?.session_id) {
        throw new Error(res.error || 'Could not start AI Auction.');
      }

      const sid = res.data.session_id;
      const tok = res.data.access_token || '';
      setAccessToken(tok);
      setState(res.data.state);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ session_id: sid, access_token: tok }));
      } catch {}

      connectSessionSocket(sid, tok);
      // Wait briefly for connect and emit ai_start
      const s = socketRef.current;
      if (s) {
        const emitStart = () => s.emit('ai_start', { session_id: sid, access_token: tok });
        if (s.connected) emitStart();
        else s.once('connect', emitStart);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to launch AI Auction.');
    } finally {
      setLoading(false);
    }
  };

  const handleResumeSaved = (sessionId: string) => {
    setErrorMsg(null);
    apiFetch<{ state: AiAuctionPublicState }>(`/api/ai-auction/${encodeURIComponent(sessionId)}`)
      .then((res) => {
        if (!res.ok || !res.data?.state) {
          setErrorMsg(res.error || 'Could not load saved session.');
          return;
        }
        setState(res.data.state);
        setAccessToken('');
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ session_id: sessionId, access_token: '' }));
        } catch {}
        connectSessionSocket(sessionId, '');
      })
      .catch(() => setErrorMsg('Could not load saved session.'));
  };

  const emitAction = (event: string, extra: Record<string, any> = {}) => {
    if (!state || !socketRef.current) return;
    socketRef.current.emit(event, {
      session_id: state.session_id,
      access_token: accessToken,
      ...extra,
    });
  };

  const handleSaveResult = async () => {
    if (!state) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ state: AiAuctionPublicState }>(
        `/api/ai-auction/${encodeURIComponent(state.session_id)}/save`,
        {
          method: 'POST',
          headers: accessToken ? { 'x-ai-guest-token': accessToken } : {},
          body: JSON.stringify({ access_token: accessToken }),
        }
      );
      if (!res.ok || !res.data?.state) {
        throw new Error(res.error || 'Failed to save result.');
      }
      setState(res.data.state);
      showToast('Result saved to your account!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save result.');
    } finally {
      setSaving(false);
    }
  };

  const handleNewAuction = () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    setState(null);
    setAccessToken('');
    setConnected(false);
    setErrorMsg(null);
  };

  const sharedProps = {
    isAuthenticated,
    userName,
    connected,
    loading,
    saving,
    isShareView: Boolean(shareToken),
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
    onCreateAndStart: handleCreateAndStart,
    onResumeSaved: handleResumeSaved,
    onBidOpening: () =>
      state?.current_player &&
      emitAction('ai_bid', { amount: state.current_player.base_price, is_explicit: true }),
    onBidIncrement: (amount: number) => emitAction('ai_bid', { increment: amount }),
    onPass: () => emitAction('ai_pass'),
    onPause: () => emitAction('ai_pause'),
    onResume: () => emitAction('ai_resume'),
    onSaveResult: handleSaveResult,
    onNewAuction: handleNewAuction,
  };

  return (
    <div className="min-h-screen bg-[#211F21] text-white">
      <AiAuctionDesktopView {...sharedProps} />
      <AiAuctionMobileView {...sharedProps} />
    </div>
  );
}

export default function AiAuctionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-9 h-9 rounded-full border-2 border-[#F0782D] border-t-transparent animate-spin" />
        </div>
      }
    >
      <AiAuctionContent />
    </Suspense>
  );
}
