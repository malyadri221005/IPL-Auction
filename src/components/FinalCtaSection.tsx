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
      <div className="relative overflow-hidden rounded-2xl sm:rounded-[28px] border border-[#F0782D]/35 bg-gradient-to-br from-[#FFF1E6] via-[#FFFFFF] to-[#FFE6D2]/65 p-6 sm:p-10 lg:p-14 shadow-md">

        <div className="relative flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 sm:gap-10">
          <div className="max-w-2xl">
            <div className="text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.24em] text-[#D9571E] mb-3.5">
              THE GAVEL IS READY
            </div>

            <h2 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black leading-[0.96] text-[#292526] tracking-tight">
              READY TO BUILD YOUR{' '}
              <span className="text-[#F0782D] italic pe-2 inline-block">
                CHAMPIONS?
              </span>
            </h2>

            <p className="text-sm sm:text-base text-[#6B6260] mt-4 sm:mt-5 leading-relaxed max-w-xl">
              Open the room selector for IPL 2027 Mini, IPL Mega, or PKL, or enter a 6-character code to join your friends immediately.
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-6 text-xs text-[#6B6260]">
              <span className="font-semibold text-[#D9571E]">IPL 2027 Mini</span>
              <span>•</span>
              <span className="font-medium">IPL Mega</span>
              <span>•</span>
              <span className="font-medium">PKL Kabaddi</span>
              <span>•</span>
              <span className="font-medium">Virtual Money Only</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3.5 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => onCreateRoom()}
              className="min-h-14 px-8 rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-sm sm:text-base shadow-[0_8px_24px_rgba(240,120,45,0.25)] flex items-center justify-center transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
            >
              Start Auction
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              className="min-h-14 px-8 rounded-full border border-[#E8DCD5] bg-white hover:bg-[#FFF1E6] hover:border-[#F0782D] text-[#292526] font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
            >
              <span>Join with Code</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
