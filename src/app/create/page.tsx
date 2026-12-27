'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import {
  getAuthSession,
  setClientAuthState,
  clearClientAuthState,
  clearAuthRedirectGuard,
} from '@/lib/auth-client';
import { Shield, ArrowRight, AlertCircle, User, Trophy, Zap, Calendar, Info } from 'lucide-react';
import { AuctionFormat, SportType } from '@/shared/types';
import { AUCTION_FORMAT_METADATA } from '@/shared/constants';

function resolveInitialFormat(sportParam: string | null, formatParam: string | null): AuctionFormat {
  const fmt = (formatParam || '').toLowerCase();
  const spt = (sportParam || '').toUpperCase();
  if (fmt === 'pkl' || spt === 'PKL') return 'PKL';
  if (fmt === 'ipl-2027-mini' || fmt === 'ipl_2027_mini' || fmt === 'mini') return 'IPL_2027_MINI';
  return 'IPL_MEGA';
}

function CreateRoomContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialFormat = resolveInitialFormat(
    searchParams?.get('sport') ?? null,
    searchParams?.get('format') ?? null
  );

  const [format, setFormat] = useState<AuctionFormat>(initialFormat);
  const [roomName, setRoomName] = useState(AUCTION_FORMAT_METADATA[initialFormat].defaultRoomName);
  const [displayName, setDisplayName] = useState('');
  const [userId, setUserId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const handleFormatSelect = (newFormat: AuctionFormat) => {
    setFormat(newFormat);
    const defaultNames = Object.values(AUCTION_FORMAT_METADATA).map(m => m.defaultRoomName);
    if (!roomName.trim() || defaultNames.includes(roomName)) {
      setRoomName(AUCTION_FORMAT_METADATA[newFormat].defaultRoomName);
    }
  };

  const redirectQuery = searchParams?.toString() || '';

  useEffect(() => {
    let isMounted = true;
    const redirectTarget = redirectQuery ? `/create?${redirectQuery}` : '/create';

    getAuthSession()
      .then(({ ok, status, data }) => {
        if (!isMounted) return;
        if (ok && data?.authenticated && data?.user) {
          clearAuthRedirectGuard();
          setClientAuthState(data.user, data.socket_token);
          setDisplayName(data.user.name);
          setUserId(data.user.id);
          setIsCheckingAuth(false);
        } else if ((ok && data?.authenticated === false) || status === 401) {
          clearClientAuthState();
          router.replace(`/login?redirect=${encodeURIComponent(redirectTarget)}`);
        } else {
          setError(data?.error || 'Unable to verify your session right now. Please refresh to try again.');
          setIsCheckingAuth(false);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        router.replace(`/login?redirect=${encodeURIComponent(redirectTarget)}`);
      });

    return () => {
      isMounted = false;
    };
  }, [router, redirectQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !userId) {
      setError('You must be logged in to create a room.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const sportType: SportType = format === 'PKL' ? 'PKL' : 'IPL';
    const fallbackName = AUCTION_FORMAT_METADATA[format].defaultRoomName;

    try {
      const res = await apiFetch<{ room_code: string; room_name: string }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          room_name: roomName.trim() || fallbackName,
          host_session_id: userId,
          host_display_name: displayName.trim(),
          sport_type: sportType,
          auction_format: format,
        }),
      });

      if (!res.ok) {
        throw new Error(res.error || 'Failed to create room');
      }

      router.push(`/room/${res.data.room_code}`);
    } catch (err: any) {
      setError(err.message || 'Error connecting to auction server');
      setIsSubmitting(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
        <div className="w-8 h-8 rounded-full border-2 border-flare border-t-transparent animate-spin mb-2" />
        <span className="text-xs text-floodlight-muted">Verifying authentication...</span>
      </div>
    );
  }

  const isPkl = format === 'PKL';
  const isMini = format === 'IPL_2027_MINI';

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-14">
      <div
        className={`scoreboard-panel rounded-card border p-6 sm:p-8 shadow-2xl transition-colors duration-200 ${
          isPkl
            ? 'border-purple-500/35'
            : isMini
              ? 'border-sky-400/35'
              : 'border-amber-500/35'
        }`}
      >
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-[.22em] text-flare mb-1.5">
            <span>Start Auction</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-floodlight tracking-tight">
            CONFIGURE AUCTION ROOM
          </h1>
          <p className="text-xs text-floodlight-muted mt-1">
            Select an auction format and launch your live multiplayer lobby
          </p>
        </div>

        {/* 3-Format Selector Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-xl bg-night border border-night-border mb-5">
          <button
            type="button"
            onClick={() => handleFormatSelect('IPL_MEGA')}
            className={`py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-bold transition-all ${
              format === 'IPL_MEGA'
                ? 'bg-amber-500/20 border border-amber-400/60 text-amber-300'
                : 'text-floodlight-muted hover:text-white border border-transparent'
            }`}
          >
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span>IPL Mega</span>
          </button>

          <button
            type="button"
            onClick={() => handleFormatSelect('IPL_2027_MINI')}
            className={`py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-bold transition-all ${
              isMini
                ? 'bg-sky-500/20 border border-sky-400/60 text-sky-300'
                : 'text-floodlight-muted hover:text-white border border-transparent'
            }`}
          >
            <Calendar className="w-4 h-4 text-sky-400 shrink-0" />
            <span>IPL 2027 Mini</span>
          </button>

          <button
            type="button"
            onClick={() => handleFormatSelect('PKL')}
            className={`py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-bold transition-all ${
              isPkl
                ? 'bg-purple-600/25 border border-purple-400/60 text-purple-300'
                : 'text-floodlight-muted hover:text-white border border-transparent'
            }`}
          >
            <Zap className="w-4 h-4 text-purple-400 shrink-0" />
            <span>PKL Kabaddi</span>
          </button>
        </div>

        {/* Format Summary Info Card */}
        <div
          className={`p-3.5 rounded-xl border text-xs mb-5 transition-colors ${
            isPkl
              ? 'border-purple-500/25 bg-purple-950/20 text-purple-200'
              : isMini
                ? 'border-sky-400/25 bg-sky-950/25 text-sky-100'
                : 'border-amber-500/25 bg-amber-950/20 text-amber-200'
          }`}
        >
          <div className="font-bold flex flex-wrap items-center justify-between gap-2">
            <span>
              {isPkl
                ? 'Pro Kabaddi League Arena'
                : isMini
                  ? 'IPL 2027 Mini Auction Arena'
                  : 'IPL Mega Auction Arena'}
            </span>
            <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-full bg-white/10">
              {isPkl
                ? '12 Franchises • ₹5 Cr'
                : isMini
                  ? '10 Official Franchises • 1 / Team'
                  : 'Custom Teams • ₹100 Cr'}
            </span>
          </div>
          <div className="text-[11px] text-floodlight-muted mt-1.5 leading-relaxed">
            {isPkl
              ? '14–18 squad slots, starting 7 on court. Raiders, defenders, and all-rounders.'
              : isMini
                ? 'Select strictly from the 10 official IPL franchises (CSK, MI, RCB, KKR, SRH, RR, DC, PBKS, GT, LSG). One manager per franchise with no custom team names.'
                : '15–25 squad slots, max 4 overseas in Playing XI. Supports custom team names and colors.'}
          </div>

          {isMini && (
            <div className="mt-2.5 pt-2.5 border-t border-sky-400/15 flex items-start gap-2 text-[11px] text-sky-200/90">
              <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              <span>
                In the room lobby, you will pick your official franchise and preview Phase 3 placeholders for retained squads, remaining purse, and available slots.
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-hammer/15 border border-hammer/30 text-hammer text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-floodlight-muted mb-1.5">
              Room Name
            </label>
            <input
              type="text"
              value={roomName}
              onChange={e => setRoomName(e.target.value)}
              placeholder={
                isPkl
                  ? 'e.g. Kabaddi Kings 2026'
                  : isMini
                    ? 'e.g. IPL 2027 Mini Auction'
                    : 'e.g. Cricket Boys 2026'
              }
              maxLength={40}
              className="w-full bg-night px-4 py-3 rounded-xl text-sm text-floodlight border border-night-border focus:border-flare focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-floodlight-muted mb-1.5">
              Host Name (Verified Account)
            </label>
            <div className="flex items-center gap-2 bg-night-raised px-4 py-3 rounded-xl border border-night-border text-sm text-floodlight font-semibold">
              <User
                className={`w-4 h-4 ${
                  isPkl ? 'text-purple-400' : isMini ? 'text-sky-400' : 'text-amber-400'
                }`}
              />
              <span>{displayName}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className={`w-full mt-3 py-3.5 rounded-pill font-extrabold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.98] ${
              isPkl
                ? 'bg-purple-600 hover:bg-purple-500 text-white'
                : isMini
                  ? 'bg-sky-500 hover:bg-sky-400 text-[#07111A]'
                  : 'bg-flare hover:bg-flare-hover text-[#17130A]'
            }`}
          >
            <span>
              {isSubmitting
                ? 'Creating Room...'
                : isMini
                  ? 'Create IPL 2027 Mini Room & Select Franchise'
                  : `Create ${isPkl ? 'PKL' : 'IPL Mega'} Room & Enter Lobby`}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Safety & Legal Notice */}
        <div className="mt-6 pt-5 border-t border-night-border/80 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs text-floodlight-muted font-semibold">
            <Shield className="w-4 h-4 text-turf" />
            <span>Virtual Money Only</span>
          </div>
          <p className="text-[11px] text-floodlight-subtle leading-relaxed">
            No real money, betting, prizes, or transactions. For social entertainment only.
          </p>
          <p className="text-[10px] text-floodlight-subtle">
            Unofficial fan game. Not affiliated with BCCI, IPL, PKL, or any franchise.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CreateRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
          <div className="w-8 h-8 rounded-full border-2 border-flare border-t-transparent animate-spin mb-2" />
          <span className="text-xs text-floodlight-muted">Loading room configurator...</span>
        </div>
      }
    >
      <CreateRoomContent />
    </Suspense>
  );
}
