'use client';

import React from 'react';
import { ArrowRight, Trophy, Zap, Shield, Sparkles } from 'lucide-react';
import { AuctionFormat } from '@/shared/types';

interface FinalCtaSectionProps {
  onCreateRoom: (target?: AuctionFormat | 'IPL' | 'PKL') => void;
  onJoinRoom: () => void;
}

export const FinalCtaSection: React.FC<FinalCtaSectionProps> = ({
  onCreateRoom,
  onJoinRoom,
}) => {
  return (
    <section
      aria-label="Start or Join an Auction"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20"
    >
      <div className="relative overflow-hidden rounded-2xl sm:rounded-[28px] border border-[#D6B65D]/30 bg-gradient-to-br from-[#14120D] via-[#0E0F13] to-[#0B0B10] p-6 sm:p-10 lg:p-14 shadow-[0_28px_80px_rgba(0,0,0,0.6)]">
        {/* Restrained Stadium Floodlight Accents */}
        <div
          aria-hidden="true"
          className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-[#D6B65D]/[0.12] blur-[100px] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-purple-600/[0.10] blur-[100px] pointer-events-none"
        />

        <div className="relative flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 sm:gap-10">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.24em] text-[#D6B65D] mb-3.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>THE GAVEL IS READY</span>
            </div>

            <h2 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black leading-[0.96] text-[#F4F0E6] tracking-tight">
              READY TO BUILD YOUR{' '}
              <span className="bg-gradient-to-r from-[#F6E2A2] via-[#D6B65D] to-[#C29B3E] bg-clip-text text-transparent italic pe-2 inline-block">
                CHAMPIONS?
              </span>
            </h2>

            <p className="text-sm sm:text-base text-[#A6A29A] mt-4 sm:mt-5 leading-relaxed max-w-xl">
              Open the room selector for IPL 2027 Mini, IPL Mega, or PKL, or enter a 6-character code to join your friends immediately.
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-6 text-xs text-[#8E8A81]">
              <span className="flex items-center gap-1.5 font-medium text-[#F3D88B]">
                <Sparkles className="w-3.5 h-3.5 text-[#D6B65D]" /> IPL 2027 Mini
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 font-medium">
                <Trophy className="w-3.5 h-3.5 text-amber-400" /> IPL Mega
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 font-medium">
                <Zap className="w-3.5 h-3.5 text-purple-400" /> PKL Kabaddi
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 font-medium">
                <Shield className="w-3.5 h-3.5 text-emerald-400" /> Virtual Money Only
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3.5 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => onCreateRoom()}
              className="min-h-14 px-8 rounded-full bg-gradient-to-r from-[#E6C96F] via-[#D6B65D] to-[#C49D3D] hover:brightness-105 text-[#141007] font-extrabold text-sm sm:text-base shadow-[0_8px_28px_rgba(214,182,93,0.28)] flex items-center justify-center gap-2.5 transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
            >
              <span>Start Auction</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              className="min-h-14 px-8 rounded-full border border-white/20 bg-white/[0.05] hover:bg-white/[0.11] hover:border-[#D6B65D]/50 text-[#F4F0E6] font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer backdrop-blur-sm"
            >
              <span>Join with Code</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
