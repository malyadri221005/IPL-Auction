'use client';

import React from 'react';

const TICKER_ITEMS = [
  { label: 'IPL MEGA AUCTION', highlight: false },
  { label: 'IPL 2027 MINI AUCTION', highlight: true },
  { label: 'PKL MEGA AUCTION', highlight: false },
  { label: 'REAL-TIME BIDDING', highlight: false },
  { label: 'BUILD YOUR DREAM SQUAD', highlight: true },
  { label: 'SPORTS AUCTION', highlight: false },
] as const;

function TickerTrackContent({ prefix }: { prefix: string }) {
  const cycles = [0, 1];
  return (
    <>
      {cycles.map((cycle) =>
        TICKER_ITEMS.map((item, idx) => (
          <span key={`${prefix}-${cycle}-${idx}`} className="inline-flex items-center shrink-0">
            <span
              className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.22em] whitespace-nowrap ${
                item.highlight ? 'text-[#F3D88B]' : 'text-[#D6B65D]'
              }`}
            >
              {item.label}
            </span>
            <span
              aria-hidden="true"
              className="mx-5 sm:mx-7 inline-block h-3 w-px bg-[#D6B65D]/45 shrink-0"
            />
          </span>
        ))
      )}
    </>
  );
}

export const AnnouncementTicker: React.FC = () => {
  return (
    <div
      id="announcement-ticker"
      aria-label="Live Auction Categories Strip"
      className="ticker-container relative w-full h-[44px] sm:h-[46px] flex items-center overflow-hidden border-y border-[#D6B65D]/35 bg-[#060609] select-none touch-pan-x"
    >
      {/* Edge gradient fades */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-24 bg-gradient-to-r from-[#060609] to-transparent z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-24 bg-gradient-to-l from-[#060609] to-transparent z-10"
      />

      {/* Reduced-motion fallback: static non-duplicated scrollable/centered strip */}
      <div className="hidden motion-reduce:flex w-full items-center justify-start sm:justify-center overflow-x-auto no-scrollbar px-4 gap-0">
        {TICKER_ITEMS.map((item, idx) => (
          <span key={`reduced-${idx}`} className="inline-flex items-center shrink-0">
            <span
              className={`text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] whitespace-nowrap ${
                item.highlight ? 'text-[#F3D88B]' : 'text-[#D6B65D]'
              }`}
            >
              {item.label}
            </span>
            {idx < TICKER_ITEMS.length - 1 && (
              <span
                aria-hidden="true"
                className="mx-4 sm:mx-6 inline-block h-3 w-px bg-[#D6B65D]/45 shrink-0"
              />
            )}
          </span>
        ))}
      </div>

      {/* Continuous right-to-left GPU-animated marquee */}
      <div className="flex w-full items-center motion-reduce:hidden">
        <div className="ticker-track flex shrink-0 items-center">
          <TickerTrackContent prefix="a" />
        </div>
        <div aria-hidden="true" className="ticker-track flex shrink-0 items-center">
          <TickerTrackContent prefix="b" />
        </div>
      </div>
    </div>
  );
};
