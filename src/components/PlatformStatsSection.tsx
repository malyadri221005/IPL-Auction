'use client';

import React, { useEffect, useState } from 'react';
import { Users, Gamepad2, Trophy, Zap } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface PlatformStatsData {
  registeredManagers: number;
  roomsCreated: number;
  iplPlayers: number;
  pklPlayers: number;
  iplFranchises: number;
  pklFranchises: number;
}

interface PlatformStatsSectionProps {
  initialStats?: Partial<PlatformStatsData>;
}

export const PlatformStatsSection: React.FC<PlatformStatsSectionProps> = ({ initialStats }) => {
  const [stats, setStats] = useState<PlatformStatsData>({
    registeredManagers: initialStats?.registeredManagers ?? 0,
    roomsCreated: initialStats?.roomsCreated ?? 0,
    iplPlayers: initialStats?.iplPlayers ?? 274,
    pklPlayers: initialStats?.pklPlayers ?? 235,
    iplFranchises: initialStats?.iplFranchises ?? 10,
    pklFranchises: initialStats?.pklFranchises ?? 12,
  });

  useEffect(() => {
    let mounted = true;
    async function fetchLiveStats() {
      try {
        const res = await apiFetch<{ success: boolean; stats: PlatformStatsData }>('/api/stats');
        if (mounted && res.ok && res.data?.stats) {
          setStats(res.data.stats);
        }
      } catch {
        // Keep initial verified dataset counts on network error
      }
    }
    fetchLiveStats();
    return () => {
      mounted = false;
    };
  }, []);

  const totalFranchises = stats.iplFranchises + stats.pklFranchises;

  return (
    <section
      id="stats"
      aria-label="Platform Statistics"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
    >
      <div className="rounded-2xl border border-white/10 bg-[#0D0E12] px-5 sm:px-8 py-5 shadow-xl">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-5 sm:gap-6">
          {/* Left Title Label */}
          <div className="shrink-0 text-center lg:text-left pr-0 lg:pr-6 border-b lg:border-b-0 lg:border-r border-white/10 pb-3 lg:pb-0 w-full lg:w-auto">
            <div className="text-[10.5px] font-bold tracking-[0.22em] text-[#8E8A81] uppercase">
              Platform Registry
            </div>
            <div className="font-display text-lg font-black tracking-wide text-[#F3D88B] uppercase">
              Verified Arena Data
            </div>
          </div>

          {/* 4 Live / Verified Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 w-full flex-1">
            <div className="flex items-center gap-3 justify-center lg:justify-start">
              <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#D6B65D] shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-xl sm:text-2xl font-black text-[#F4F0E6] leading-none">
                  {stats.registeredManagers > 0
                    ? stats.registeredManagers.toLocaleString()
                    : `${totalFranchises}`}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#8E8A81] mt-1 uppercase font-semibold tracking-wider">
                  {stats.registeredManagers > 0 ? 'Managers' : 'Official Franchises'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 justify-center lg:justify-start">
              <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#F4F0E6] shrink-0">
                <Gamepad2 className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-xl sm:text-2xl font-black text-[#F4F0E6] leading-none">
                  {stats.roomsCreated > 0 ? stats.roomsCreated.toLocaleString() : '3 Formats'}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#8E8A81] mt-1 uppercase font-semibold tracking-wider">
                  {stats.roomsCreated > 0 ? 'Rooms Created' : 'Live Auction Modes'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 justify-center lg:justify-start">
              <div className="w-9 h-9 rounded-xl bg-[#D6B65D]/10 border border-[#D6B65D]/25 flex items-center justify-center text-[#D6B65D] shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-xl sm:text-2xl font-black text-[#F4F0E6] leading-none">
                  {stats.iplPlayers}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#8E8A81] mt-1 uppercase font-semibold tracking-wider">
                  IPL Mega Players
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 justify-center lg:justify-start">
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-400/25 flex items-center justify-center text-purple-300 shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-xl sm:text-2xl font-black text-[#F4F0E6] leading-none">
                  {stats.pklPlayers}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#8E8A81] mt-1 uppercase font-semibold tracking-wider">
                  PKL Players
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
