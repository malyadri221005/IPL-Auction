'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  getAuthSession,
  setClientAuthState,
  clearClientAuthState,
} from '@/lib/auth-client';
import { formatCurrency } from '@/shared/constants';
import {
  C14_DEFAULT_TIMER_SECONDS,
  C14_PURSE_PRESETS,
} from '@/shared/challenge-14-0';
import { XI_DEFAULT_PURSE } from '@/shared/ipl-xi-rules';

interface RecentRoomSummary {
  room_code: string;
  room_name: string;
  phase: string;
  participant_count: number;
  max_participants: number;
  starting_purse: number;
  is_host: boolean;
  updated_at: number;
}

export default function Challenge140HubPage() {
  const router = useRouter();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userName, setUserName] = useState('');
  const [roomName, setRoomName] = useState('14-0 Championship Room');
  const [maxParticipants, setMaxParticipants] = useState(6);
  const [startingPurse, setStartingPurse] = useState<number>(XI_DEFAULT_PURSE);
  const [timerSeconds, setTimerSeconds] = useState(C14_DEFAULT_TIMER_SECONDS);
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentRooms, setRecentRooms] = useState<RecentRoomSummary[]>([]);

  useEffect(() => {
    let active = true;
    getAuthSession()
      .then(async ({ ok, status, data }) => {
        if (!active) return;
        if (ok && data?.authenticated && data?.user) {
          setClientAuthState(data.user, data.socket_token);
          setUserName(data.user.name);
          setCheckingAuth(false);
          const roomsRes = await apiFetch<{ rooms: RecentRoomSummary[] }>('/api/challenge-14-0');
          if (active && roomsRes.ok && Array.isArray(roomsRes.data?.rooms)) {
            setRecentRooms(roomsRes.data.rooms);
          }
        } else if ((ok && data?.authenticated === false) || status === 401) {
          clearClientAuthState();
          router.replace('/login?redirect=%2Fchallenge-14-0');
        } else {
          setError(data?.error || 'Unable to verify your session.');
          setCheckingAuth(false);
        }
      })
      .catch(() => {
        if (active) router.replace('/login?redirect=%2Fchallenge-14-0');
      });

    return () => {
      active = false;
    };
  }, [router]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ room_code: string }>('/api/challenge-14-0', {
        method: 'POST',
        body: JSON.stringify({
          room_name: roomName.trim() || '14-0 Auction Challenge',
          max_participants: maxParticipants,
          starting_purse: startingPurse,
          timer_seconds: timerSeconds,
        }),
      });
      if (!res.ok || !res.data?.room_code) {
        throw new Error(res.error || 'Could not create 14-0 Challenge room.');
      }
      router.push(`/challenge-14-0/${res.data.room_code}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create room. Make sure the auction server is running.');
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) {
      setError('Enter a valid 6-character room code.');
      return;
    }
    setError(null);
    setJoining(true);
    try {
      const res = await apiFetch(`/api/challenge-14-0/${encodeURIComponent(code)}`);
      if (!res.ok) {
        throw new Error(res.error || `Room ${code} was not found.`);
      }
      router.push(`/challenge-14-0/${code}`);
    } catch (err: any) {
      setError(err.message || 'Unable to join room.');
      setJoining(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4">
        <div className="w-9 h-9 rounded-full border-2 border-[#F0782D] border-t-transparent animate-spin" />
        <p className="text-xs text-[#C8C1C1]">Checking authentication for 14-0 Challenge...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8C1C1] hover:text-[#F5BD18] transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sports Auction</span>
        </Link>

        <div className="rounded-2xl border border-[#4B4449] bg-gradient-to-b from-[#302C30] to-[#211F21] p-5 sm:p-8 shadow-sm">
          <div className="inline-flex items-center rounded-full border border-[#F0782D]/45 bg-[#F0782D]/12 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#F5BD18] mb-3">
            IPL Multiplayer · New Mode
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-black text-white tracking-tight leading-none">
            14-0 AUCTION CHALLENGE
          </h1>
          <p className="text-xs sm:text-sm text-[#C8C1C1] mt-3 max-w-2xl leading-relaxed">
            Compete with <strong className="text-white">2–10 friends</strong> in a live random-nomination IPL auction to build an eligible 11-player XI, then battle through a seeded <strong className="text-[#F5BD18]">14-match simulated tournament</strong>. Signed in as <span className="text-[#4ADE80] font-semibold">{userName}</span>.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5">
            <div className="rounded-xl bg-[#211F21] border border-[#4B4449] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Squad Size</div>
              <div className="font-display text-xl font-black text-[#F5BD18]">11 Players</div>
            </div>
            <div className="rounded-xl bg-[#211F21] border border-[#4B4449] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Overseas Cap</div>
              <div className="font-display text-xl font-black text-white">Max 4 OS</div>
            </div>
            <div className="rounded-xl bg-[#211F21] border border-[#4B4449] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Wicketkeeper</div>
              <div className="font-display text-xl font-black text-white">Min 1 WK</div>
            </div>
            <div className="rounded-xl bg-[#211F21] border border-[#4B4449] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#C8C1C1]">Player Pool</div>
              <div className="font-display text-xl font-black text-[#4ADE80]">274 IPL</div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Create Room Form */}
        <form
          onSubmit={handleCreateRoom}
          className="lg:col-span-2 rounded-2xl border border-[#4B4449] bg-[#302C30] p-5 sm:p-6 flex flex-col gap-5"
        >
          <div>
            <h2 className="font-display text-2xl font-black text-white">
              Create a 14-0 Room
            </h2>
            <p className="text-xs text-[#C8C1C1] mt-1">
              Every participant receives the exact same starting purse. You control when the live auction begins.
            </p>
          </div>

          <div>
            <label htmlFor="c14-room-name" className="block text-xs font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
              Room Name
            </label>
            <input
              id="c14-room-name"
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              maxLength={60}
              className="w-full h-11 rounded-xl bg-[#302C30] border border-[#4B4449] focus:border-[#F0782D] focus:outline-none px-3.5 text-sm text-white"
              placeholder="Weekend 14-0 Cup"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c14-capacity" className="block text-xs font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Room Capacity ({maxParticipants} Players)
              </label>
              <input
                id="c14-capacity"
                type="range"
                min={2}
                max={10}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full accent-[#D6B65D] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#C8C1C1] mt-1">
                <span>2 Players</span>
                <span>6 Players</span>
                <span>10 Players</span>
              </div>
            </div>

            <div>
              <label htmlFor="c14-timer" className="block text-xs font-bold uppercase tracking-wider text-[#C8C1C1] mb-1.5">
                Bid Timer ({timerSeconds}s)
              </label>
              <input
                id="c14-timer"
                type="range"
                min={8}
                max={30}
                value={timerSeconds}
                onChange={(e) => setTimerSeconds(Number(e.target.value))}
                className="w-full accent-[#D6B65D] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#C8C1C1] mt-1">
                <span>8s Fast</span>
                <span>15s Std</span>
                <span>30s Relaxed</span>
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-[#C8C1C1] mb-2">
              Equal Starting Purse
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {C14_PURSE_PRESETS.map((preset) => {
                const active = startingPurse === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setStartingPurse(preset.value)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold transition-all cursor-pointer ${
                      active
                        ? 'border-[#F0782D] bg-[#F0782D]/18 text-[#F5BD18]'
                        : 'border-[#4B4449] bg-[#302C30] text-[#C8C1C1] hover:border-[#4B4449]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#F0782D] to-[#FF8A24] text-white font-extrabold text-sm flex items-center justify-center hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
          >
            {creating ? 'Creating Room...' : 'Create 14-0 Room'}
          </button>
        </form>

        {/* Join Room Form + Rules */}
        <div className="flex flex-col gap-5">
          <form
            onSubmit={handleJoinRoom}
            className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-5 sm:p-6 flex flex-col gap-4"
          >
            <div>
              <h2 className="font-display text-2xl font-black text-white">
                Join with Code
              </h2>
              <p className="text-xs text-[#C8C1C1] mt-1">
                Enter your friend&apos;s 6-character 14-0 room code.
              </p>
            </div>

            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="ABC234"
              aria-label="Room Code"
              className="w-full h-12 rounded-xl bg-[#302C30] border border-[#4B4449] focus:border-emerald-400 focus:outline-none px-4 text-center font-mono text-xl font-black tracking-[0.28em] text-white uppercase"
            />

            <button
              type="submit"
              disabled={joining || joinCode.length !== 6}
              className="w-full min-h-[46px] rounded-full border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-[#4ADE80] font-bold text-sm flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
            >
              {joining ? 'Joining...' : 'Enter Room Lobby'}
            </button>
          </form>

          <div className="rounded-2xl border border-[#4B4449] bg-[#302C30] p-5 text-xs text-[#C8C1C1] space-y-2">
            <div className="text-[#F5BD18] font-bold uppercase tracking-wider text-[11px]">
              Tournament Rules
            </div>
            <p>· Budget reserve automatically protects ₹20L+ per empty slot (plus WK slot).</p>
            <p>· Server-authoritative random player nominations with zero repeats.</p>
            <p>· Every team plays exactly 14 simulated matches using a stored reproducible seed.</p>
            <p>· Ranking: Wins → Team Rating → Remaining Purse.</p>
          </div>
        </div>
      </div>

      {/* Recent Active / Completed Rooms */}
      {recentRooms.length > 0 && (
        <div className="mt-7 rounded-2xl border border-[#4B4449] bg-[#302C30] p-5 sm:p-6">
          <h2 className="font-display text-xl font-black text-white mb-3">
            Your Recent 14-0 Rooms
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentRooms.map((r) => (
              <Link
                key={r.room_code}
                href={`/challenge-14-0/${r.room_code}`}
                className="rounded-xl border border-[#4B4449] bg-[#302C30] hover:border-[#F0782D]/50 p-4 transition-colors flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#F5BD18]">{r.room_code}</span>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-[#211F21] text-[#C8C1C1]">
                    {r.phase}
                  </span>
                </div>
                <div className="font-bold text-sm text-white truncate">{r.room_name}</div>
                <div className="text-[11px] text-[#C8C1C1]">
                  {r.participant_count}/{r.max_participants} teams · {formatCurrency(r.starting_purse)}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
