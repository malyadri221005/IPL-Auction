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
      <div className="rounded-2xl border border-[#702326] bg-gradient-to-r from-[#4B2529] via-[#702326]/90 to-[#302C30] px-5 sm:px-8 py-5 shadow-md">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-5 sm:gap-6">
          {/* Left Title Label */}
          <div className="shrink-0 text-center lg:text-left pr-0 lg:pr-6 border-b lg:border-b-0 lg:border-r border-white/15 pb-3 lg:pb-0 w-full lg:w-auto">
            <div className="text-[10.5px] font-bold tracking-[0.22em] text-[#D2C9C8] uppercase">
              Platform Registry
            </div>
            <div className="font-display text-lg font-black tracking-wide text-[#F5BD18] uppercase">
              Verified Arena Data
            </div>
          </div>

          {/* 4 Live / Verified Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 w-full flex-1">
            <div className="text-center lg:text-left">
              <div className="font-display text-xl sm:text-2xl font-black text-white leading-none">
                {stats.registeredManagers > 0
                  ? stats.registeredManagers.toLocaleString()
                  : `${totalFranchises}`}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#D2C9C8] mt-1 uppercase font-semibold tracking-wider">
                {stats.registeredManagers > 0 ? 'Managers' : 'Official Franchises'}
              </div>
            </div>

            <div className="text-center lg:text-left">
              <div className="font-display text-xl sm:text-2xl font-black text-white leading-none">
                {stats.roomsCreated > 0 ? stats.roomsCreated.toLocaleString() : '3 Formats'}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#D2C9C8] mt-1 uppercase font-semibold tracking-wider">
                {stats.roomsCreated > 0 ? 'Rooms Created' : 'Live Auction Modes'}
              </div>
            </div>

            <div className="text-center lg:text-left">
              <div className="font-display text-xl sm:text-2xl font-black text-[#FF852E] leading-none">
                {stats.iplPlayers}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#D2C9C8] mt-1 uppercase font-semibold tracking-wider">
                IPL Mega Players
              </div>
            </div>

            <div className="text-center lg:text-left">
              <div className="font-display text-xl sm:text-2xl font-black text-[#F5BD18] leading-none">
                {stats.pklPlayers}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#D2C9C8] mt-1 uppercase font-semibold tracking-wider">
                PKL Players
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
