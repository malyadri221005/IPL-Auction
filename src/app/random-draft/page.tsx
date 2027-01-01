'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getAuthSession, setClientAuthState } from '@/lib/auth-client';
import { DRAFT_DEFAULT_PURSE, RandomDraftPublicState } from '@/shared/random-draft';
import { RandomDraftDesktopView } from '@/components/modes/RandomDraftDesktopView';
import { RandomDraftMobileView } from '@/components/modes/RandomDraftMobileView';
import type { SavedDraftSummary } from '@/components/modes/random-draft-view-types';

const STORAGE_KEY = 'random_draft_last_session';

function RandomDraftContent() {
  const searchParams = useSearchParams();
  const shareToken = searchParams?.get('share') || '';

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userName, setUserName] = useState('');
  const [teamName, setTeamName] = useState('My Draft XI');
  const [startingPurse, setStartingPurse] = useState<number>(DRAFT_DEFAULT_PURSE);

  const [state, setState] = useState<RandomDraftPublicState | null>(null);
  const [accessToken, setAccessToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [savedDrafts, setSavedDrafts] = useState<SavedDraftSummary[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2500);
  }, []);

  useEffect(() => {
    let active = true;
    getAuthSession()
      .then(async ({ ok, data }) => {
        if (!active) return;
        if (ok && data?.authenticated && data?.user) {
          setClientAuthState(data.user, data.socket_token);
          setIsAuthenticated(true);
          setUserName(data.user.name);
          const listRes = await apiFetch<{ sessions: SavedDraftSummary[] }>('/api/random-draft');
          if (active && listRes.ok && Array.isArray(listRes.data?.sessions)) {
            setSavedDrafts(listRes.data.sessions);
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
    apiFetch<{ state: RandomDraftPublicState }>(`/api/random-draft/${encodeURIComponent(shareToken)}`)
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data?.state) setState(res.data.state);
        else setErrorMsg(res.error || 'Shared draft result not found.');
      })
      .catch(() => {
        if (active) setErrorMsg('Could not load shared draft.');
      });
    return () => {
      active = false;
    };
  }, [shareToken]);

  // Restore last active draft on refresh
  useEffect(() => {
    if (shareToken) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed?.session_id) return;
      apiFetch<{ state: RandomDraftPublicState }>(`/api/random-draft/${encodeURIComponent(parsed.session_id)}`, {
        headers: parsed.access_token ? { 'x-draft-guest-token': parsed.access_token } : {},
      })
        .then((res) => {
          if (res.ok && res.data?.state) {
            setAccessToken(parsed.access_token || '');
            setState(res.data.state);
          } else {
            localStorage.removeItem(STORAGE_KEY);
          }
        })
        .catch(() => {});
    } catch {}
  }, [shareToken]);

  const handleStart = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        session_id: string;
        access_token: string;
        state: RandomDraftPublicState;
      }>('/api/random-draft', {
        method: 'POST',
        body: JSON.stringify({
          team_name: teamName.trim() || 'My Draft XI',
          starting_purse: startingPurse,
        }),
      });
      if (!res.ok || !res.data?.state) throw new Error(res.error || 'Could not start draft.');
      setState(res.data.state);
      setAccessToken(res.data.access_token || '');
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ session_id: res.data.session_id, access_token: res.data.access_token || '' })
        );
      } catch {}
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to start Random Pick Draft.');
    } finally {
      setLoading(false);
    }
  };

  const performTurn = async (action: 'pick' | 'skip') => {
    if (!state?.current_offer || acting) return;
    setActing(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ state: RandomDraftPublicState }>(
        `/api/random-draft/${encodeURIComponent(state.session_id)}/${action}`,
        {
          method: 'POST',
          headers: accessToken ? { 'x-draft-guest-token': accessToken } : {},
          body: JSON.stringify({
            access_token: accessToken,
            turn_seq: state.current_offer.turn_seq,
            player_id: state.current_offer.player.id,
          }),
        }
      );
      if (!res.ok || !res.data?.state) {
        throw new Error(res.error || `Could not ${action} player.`);
      }
      const prevName = state.current_offer.player.name;
      setState(res.data.state);
      showToast(action === 'pick' ? `Picked ${prevName}!` : `Skipped ${prevName}.`);
    } catch (err: any) {
      setErrorMsg(err.message || `Action failed.`);
    } finally {
      setActing(false);
    }
  };

  const handleSave = async () => {
    if (!state) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ state: RandomDraftPublicState }>(
        `/api/random-draft/${encodeURIComponent(state.session_id)}/save`,
        {
          method: 'POST',
          headers: accessToken ? { 'x-draft-guest-token': accessToken } : {},
          body: JSON.stringify({ access_token: accessToken }),
        }
      );
      if (!res.ok || !res.data?.state) throw new Error(res.error || 'Could not save draft.');
      setState(res.data.state);
      showToast('Draft saved to your account!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleResumeSaved = (sessionId: string) => {
    setErrorMsg(null);
    apiFetch<{ state: RandomDraftPublicState }>(`/api/random-draft/${encodeURIComponent(sessionId)}`)
      .then((res) => {
        if (!res.ok || !res.data?.state) {
          setErrorMsg(res.error || 'Could not load saved draft.');
          return;
        }
        setState(res.data.state);
        setAccessToken('');
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ session_id: sessionId, access_token: '' }));
        } catch {}
      })
      .catch(() => setErrorMsg('Could not load saved draft.'));
  };

  const handleRestart = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    setState(null);
    setAccessToken('');
    setErrorMsg(null);
  };

  const props = {
    isAuthenticated,
    userName,
    loading,
    acting,
    saving,
    isShareView: Boolean(shareToken),
    errorMsg,
    toastMsg,
    teamName,
    startingPurse,
    setTeamName,
    setStartingPurse,
    state,
    savedDrafts,
    onStart: handleStart,
    onPick: () => performTurn('pick'),
    onSkip: () => performTurn('skip'),
    onSaveResult: handleSave,
    onResumeSaved: handleResumeSaved,
    onRestart: handleRestart,
  };

  return (
    <div className="min-h-screen bg-[#211F21] text-white">
      <RandomDraftDesktopView {...props} />
      <RandomDraftMobileView {...props} />
    </div>
  );
}

export default function RandomDraftPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-9 h-9 rounded-full border-2 border-[#F0782D] border-t-transparent animate-spin" />
        </div>
      }
    >
      <RandomDraftContent />
    </Suspense>
  );
}
