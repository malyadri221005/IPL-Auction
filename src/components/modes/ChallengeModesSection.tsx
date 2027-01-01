'use client';

import React from 'react';
import Link from 'next/link';

/**
 * Homepage section showcasing ALL THREE new IPL interactive challenge modes:
 *   1. 14-0 Auction Challenge
 *   2. AI Auction Challenge
 *   3. Random Pick Draft
 *
 * Independently composed Desktop (`hidden md:grid md:grid-cols-3`) and Mobile
 * (`md:hidden flex-col`) layouts. Preserves every existing IPL Mega, IPL 2027
 * Mini, and PKL entry untouched.
 */
export const ChallengeModesSection: React.FC = () => {
  return (
    <section
      id="ipl-challenges"
      aria-label="New IPL Auction Challenges"
      className="relative w-full py-10 sm:py-14 bg-[#FFF1E6] border-t border-[#E8DCD5]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 sm:mb-8">
          <div>
            <div className="inline-flex items-center rounded-full border border-[#F0782D]/35 bg-[#FFE6D2] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#D9571E] mb-2">
              New IPL Experiences
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-[#292526]">
              PLAY IPL CHALLENGE MODES
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#6B6260] max-w-md leading-relaxed">
            Built on the canonical 274-player IPL pool with strict Playing XI rules (11 players · max 4 overseas · min 1 wicketkeeper).
          </p>
        </div>

        {/* ===============================================================
            DESKTOP & TABLET LAYOUT (Spacious 3-column showcase)
           =============================================================== */}
        <div className="hidden md:grid md:grid-cols-3 gap-5 lg:gap-6">
          {/* Card 1: 14-0 Auction Challenge */}
          <div className="group relative overflow-hidden rounded-2xl border border-[#E8DCD5] hover:border-[#F0782D] bg-white p-6 flex flex-col justify-between shadow-sm transition-all duration-300">
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-emerald-600/25 bg-emerald-50 text-emerald-700 text-[9.5px] font-extrabold uppercase tracking-wider">
                  Multiplayer · Login
                </span>
              </div>

              <h3 className="font-display text-2xl lg:text-[26px] font-black text-[#292526] tracking-tight leading-tight">
                14-0 Auction Challenge
              </h3>
              <p className="text-xs lg:text-[13px] text-[#6B6260] mt-2.5 leading-relaxed">
                Draft an IPL XI against 2–10 friends, then compete in a seeded 14-match simulated tournament with shareable result cards.
              </p>

              <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-[#E8DCD5]">
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#D9571E]">2–10</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Friends</div>
                </div>
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-emerald-700">14</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Matches</div>
                </div>
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#292526]">₹100 Cr</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Default</div>
                </div>
              </div>
            </div>

            <Link
              href="/challenge-14-0"
              className="relative z-10 mt-5 w-full min-h-[46px] rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-xs lg:text-sm flex items-center justify-center shadow-sm transition-all"
            >
              Play 14-0 Challenge
            </Link>
          </div>

          {/* Card 2: AI Auction Challenge */}
          <div className="group relative overflow-hidden rounded-2xl border border-[#E8DCD5] hover:border-[#F0782D] bg-white p-6 flex flex-col justify-between shadow-sm transition-all duration-300">
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-[#F0782D]/35 bg-[#FFE6D2] text-[#D9571E] text-[9.5px] font-extrabold uppercase tracking-wider">
                  Solo · Guest OK
                </span>
              </div>

              <h3 className="font-display text-2xl lg:text-[26px] font-black text-[#292526] tracking-tight leading-tight">
                AI Auction Challenge
              </h3>
              <p className="text-xs lg:text-[13px] text-[#6B6260] mt-2.5 leading-relaxed">
                Face 1–9 computer-controlled franchises with Star Chaser, Bargain Hunter, and Balanced Builder strategies.
              </p>

              <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-[#E8DCD5]">
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#D9571E]">1–9</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">AI Bots</div>
                </div>
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#D9571E]">3</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Styles</div>
                </div>
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#292526]">₹100 Cr</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Default</div>
                </div>
              </div>
            </div>

            <Link
              href="/ai-auction"
              className="relative z-10 mt-5 w-full min-h-[46px] rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-xs lg:text-sm flex items-center justify-center shadow-sm transition-all"
            >
              Start AI Auction
            </Link>
          </div>

          {/* Card 3: Random Pick Draft */}
          <div className="group relative overflow-hidden rounded-2xl border border-[#E8DCD5] hover:border-[#F0782D] bg-white p-6 flex flex-col justify-between shadow-sm transition-all duration-300">
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-[#F0782D]/35 bg-[#FFE6D2] text-[#D9571E] text-[9.5px] font-extrabold uppercase tracking-wider">
                  Fast Solo · Guest OK
                </span>
              </div>

              <h3 className="font-display text-2xl lg:text-[26px] font-black text-[#292526] tracking-tight leading-tight">
                Random Pick Draft
              </h3>
              <p className="text-xs lg:text-[13px] text-[#6B6260] mt-2.5 leading-relaxed">
                Reveal one random IPL player at a fixed price. Pick to build your XI or spend one of your 3 skips wisely.
              </p>

              <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-[#E8DCD5]">
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#D9571E]">3</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Skips</div>
                </div>
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#D9571E]">Fixed</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Price</div>
                </div>
                <div className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] py-2 px-1 text-center">
                  <div className="font-display text-base font-black text-[#292526]">11</div>
                  <div className="text-[9px] uppercase tracking-wider text-[#6B6260]">Picks</div>
                </div>
              </div>
            </div>

            <Link
              href="/random-draft"
              className="relative z-10 mt-5 w-full min-h-[46px] rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-xs lg:text-sm flex items-center justify-center shadow-sm transition-all"
            >
              Launch Draft
            </Link>
          </div>
        </div>

        {/* ===============================================================
            MOBILE LAYOUT (Independently stacked phone-first cards)
           =============================================================== */}
        <div className="md:hidden flex flex-col gap-3">
          <Link
            href="/challenge-14-0"
            className="rounded-2xl border border-[#E8DCD5] bg-white p-4 flex items-center justify-between gap-3 min-h-[72px] shadow-sm active:scale-[0.99] transition-transform"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-700">Multiplayer · 2–10</div>
              <div className="font-display text-xl font-black text-[#292526] leading-tight">14-0 Auction Challenge</div>
              <p className="text-[11.5px] text-[#6B6260] leading-snug mt-0.5">Live XI bidding + 14-match tournament.</p>
            </div>
            <span className="text-xs font-bold text-[#D9571E] shrink-0">Play</span>
          </Link>

          <Link
            href="/ai-auction"
            className="rounded-2xl border border-[#E8DCD5] bg-white p-4 flex items-center justify-between gap-3 min-h-[72px] shadow-sm active:scale-[0.99] transition-transform"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#D9571E]">Solo · Guest OK</div>
              <div className="font-display text-xl font-black text-[#292526] leading-tight">AI Auction Challenge</div>
              <p className="text-[11.5px] text-[#6B6260] leading-snug mt-0.5">Bid live vs 1–9 AI franchises.</p>
            </div>
            <span className="text-xs font-bold text-[#D9571E] shrink-0">Start</span>
          </Link>

          <Link
            href="/random-draft"
            className="rounded-2xl border border-[#E8DCD5] bg-white p-4 flex items-center justify-between gap-3 min-h-[72px] shadow-sm active:scale-[0.99] transition-transform"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#D9571E]">Fast Solo · 3 Skips</div>
              <div className="font-display text-xl font-black text-[#292526] leading-tight">Random Pick Draft</div>
              <p className="text-[11.5px] text-[#6B6260] leading-snug mt-0.5">Pick or skip random fixed-price IPL stars.</p>
            </div>
            <span className="text-xs font-bold text-[#D9571E] shrink-0">Launch</span>
          </Link>

          <div className="text-center text-[10.5px] text-[#6B6260] pt-1">
            Canonical 274 IPL players · 11-player XI rules
          </div>
        </div>
      </div>
    </section>
  );
};
