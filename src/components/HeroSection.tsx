'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { getAuthSession } from '@/lib/auth-client';
import { AuctionFormat } from '@/shared/types';
import {
  DEFAULT_PKL_ROOM_SETTINGS,
  DEFAULT_ROOM_SETTINGS,
  MAX_ROOM_PARTICIPANTS,
  OFFICIAL_IPL_FRANCHISES,
  formatCurrency,
} from '@/shared/constants';
import { ALL_PLAYERS } from '@/shared/player-data';
import { ALL_PKL_PLAYERS, PKL_FRANCHISES } from '@/shared/pkl-player-data';
import { IPL_2027_MINI_PLAYERS } from '@/shared/ipl-2027-mini-data';

interface HeroSectionProps {
  onCreateRoom: (target?: AuctionFormat | 'IPL' | 'PKL') => void;
  onJoinRoom: () => void;
}

const EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const HeroSection: React.FC<HeroSectionProps> = ({ onCreateRoom, onJoinRoom }) => {
  const prefersReducedMotion = useReducedMotion();
  const [hasScrolled, setHasScrolled] = useState(false);
  const [userName, setUserName] = useState<string>('');
  const heroRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // Subtle GPU-only depth parallax when scrolling down from hero
  const bgParallaxY = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const playerParallaxY = useTransform(scrollYProgress, [0, 1], [0, 26]);

  useEffect(() => {
    const handleScroll = () => {
      setHasScrolled(window.scrollY > 36);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let active = true;
    try {
      const cached = localStorage.getItem('ipl_auth_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.name) setUserName(parsed.name);
      } else {
        const displayName = localStorage.getItem('ipl_display_name');
        if (displayName) setUserName(displayName);
      }
    } catch {}

    getAuthSession()
      .then(({ ok, data }) => {
        if (active && ok && data?.authenticated && data?.user?.name) {
          setUserName(data.user.name);
        }
      })
      .catch(() => {});

    const handleAuthChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ name?: string } | null>;
      setUserName(customEvent.detail?.name || '');
    };
    window.addEventListener('ipl-auth-change', handleAuthChange);
    return () => {
      active = false;
      window.removeEventListener('ipl-auth-change', handleAuthChange);
    };
  }, []);

  const handleScrollDown = () => {
    const arenaSection = document.getElementById('arenas');
    if (arenaSection) {
      arenaSection.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    } else {
      window.scrollTo({
        top: window.innerHeight - 72,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  };

  const containerVariants = {
    hidden: { opacity: prefersReducedMotion ? 1 : 0 },
    visible: {
      opacity: 1,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : {
          staggerChildren: 0.08,
          delayChildren: 0.06,
        },
    },
  };

  const itemVariants = {
    hidden: prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 },
    visible: {
      opacity: 1,
      y: 0,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : { duration: 0.65, ease: EDITORIAL_EASE },
    },
  };

  return (
    <section
      ref={heroRef}
      aria-label="IPL 2027 Mini Auction Featured Hero"
      className="relative w-full overflow-hidden bg-[#FFF8F2] min-h-0 sm:min-h-[620px] lg:min-h-[680px] h-auto sm:h-[calc(100dvh-var(--nav-height,64px)-18px)] sm:max-h-[860px] flex flex-col justify-center"
    >
      {/* Top hairline accent (desktop/tablet) */}
      <div className="hidden sm:block absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#F0782D] via-[#FF852E] to-[#F5BD18] z-30 pointer-events-none" />

      {/* =========================================================================
          1. BRIGHT SRH ORANGE ATMOSPHERE (desktop/tablet)
         ========================================================================= */}
      <div className="hidden sm:block absolute inset-0 pointer-events-none select-none overflow-hidden z-0">
        <div className="absolute inset-0 bg-gradient-to-b from-[#FFF1E6] via-[#FFF8F2] to-[#FFF8F2]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(240,120,45,0.12)_0%,_transparent_62%)]" />
      </div>

      {/* =========================================================================
          2. DESKTOP & TABLET LAYOUT (lg+: 3-column Left IPL Mega Card | Center Hero | Right PKL Card)
         ========================================================================= */}
      <div className="hidden sm:grid relative w-full max-w-[1480px] 2xl:max-w-[1680px] h-full mx-auto grid-cols-1 lg:grid-cols-[minmax(250px,315px)_1fr_minmax(250px,315px)] xl:grid-cols-[minmax(280px,340px)_1fr_minmax(280px,340px)] items-center gap-5 xl:gap-8 z-20 px-5 xl:px-8">

        {/* LEFT CARD: IPL 2027 MEGA AUCTION */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: playerParallaxY }}
          initial={prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -32 }}
          animate={{ opacity: 1, x: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.75, ease: EDITORIAL_EASE }}
          className="hidden lg:flex w-full z-20"
        >
          <div className="group relative w-full rounded-2xl border border-[#E8DCD5] hover:border-[#F0782D] bg-white overflow-hidden shadow-[0_10px_28px_rgba(41,37,38,0.07)] transition-all duration-300 flex flex-col">
            {/* Clean Light SRH Card Header */}
            <div className="bg-[#FFE6D2]/75 border-b border-[#E8DCD5] px-4 py-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0782D] text-white text-[9.5px] font-extrabold uppercase tracking-wider">
                IPL Mega
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-600/25 bg-emerald-50 text-emerald-700 text-[9.5px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                <span>Live</span>
              </span>
            </div>

            {/* Card Body */}
            <div className="p-4 xl:p-5 flex flex-col flex-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D9571E] mb-1">
                Cricket · 2027 Edition
              </div>
              <h2 className="font-display text-xl xl:text-2xl font-black text-[#292526] tracking-tight leading-tight">
                IPL 2027 MEGA AUCTION
              </h2>
              <p className="text-[11.5px] xl:text-xs text-[#6B6260] mt-2 leading-relaxed">
                Full-scale mega auction with franchise jerseys, complete player pool, and strategic purse bidding.
              </p>

              <div className="grid grid-cols-3 gap-1.5 mt-4 pt-3 border-t border-[#E8DCD5]">
                <div className="rounded-lg bg-[#FFF8F2] border border-[#E8DCD5] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#D9571E]">{ALL_PLAYERS.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#6B6260]">Players</div>
                </div>
                <div className="rounded-lg bg-[#FFF8F2] border border-[#E8DCD5] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#D9571E]">{OFFICIAL_IPL_FRANCHISES.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#6B6260]">Teams</div>
                </div>
                <div className="rounded-lg bg-[#FFF8F2] border border-[#E8DCD5] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#D9571E]">{formatCurrency(DEFAULT_ROOM_SETTINGS.purse)}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#6B6260]">Purse</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCreateRoom('IPL_MEGA')}
                className="mt-4 w-full h-10 rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-xs flex items-center justify-center transition-all duration-200 cursor-pointer"
              >
                Explore Auction
              </button>
            </div>
          </div>
        </motion.div>

        {/* CENTER EDITORIAL COLUMN */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="relative z-30 w-full max-w-[540px] xl:max-w-[600px] mx-auto px-2 sm:px-4 py-6 flex flex-col items-center text-center"
        >
          {/* Featured Auction Badge */}
          <motion.div variants={itemVariants} className="mb-3 sm:mb-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F0782D]/40 bg-[#FFE6D2] px-4 py-1.5 shadow-sm">
              <span className="text-[#D9571E] font-extrabold text-[10px] sm:text-[11px] tracking-[0.22em] uppercase">
                FEATURED AUCTION
              </span>
              <span className="h-3 w-px bg-[#F0782D]/40" />
              <span className="font-mono font-black text-[11px] sm:text-xs text-white bg-[#F0782D] px-2 py-0.5 rounded-full tracking-wider">
                2027
              </span>
            </div>
          </motion.div>

          {/* Featured Event Eyebrow */}
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-bold uppercase tracking-[0.26em] text-[#D9571E] mb-2"
          >
            <span className="w-5 h-px bg-[#F0782D]" />
            <span>
              IPL <span className="text-[#702326] font-black text-sm sm:text-base">2027</span> MINI AUCTION
            </span>
            <span className="w-5 h-px bg-[#F0782D]" />
          </motion.div>

          {/* Editorial Headline (Staggered Reveal) */}
          <motion.h1
            variants={itemVariants}
            className="font-display font-bold tracking-tight text-[#292526] text-[clamp(2.25rem,4.1vw,4.15rem)] leading-[0.98] text-center"
          >
            <span className="block">BUILD YOUR</span>
            <span className="block mt-1 text-[#F0782D] italic pe-1.5">
              ULTIMATE SQUAD
            </span>
          </motion.h1>

          {/* Supporting Description */}
          <motion.p
            variants={itemVariants}
            className="mt-3.5 sm:mt-4 text-[13.5px] sm:text-[15px] text-[#6B6260] max-w-md lg:max-w-lg leading-relaxed font-normal"
          >
            Step into the <span className="text-[#292526] font-semibold">IPL 2027 Mini Auction</span> — bid live with friends across real-time multiplayer rooms, manage your franchise purse, and compete across IPL &amp; PKL.
          </motion.p>

          {/* Primary & Secondary CTAs */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-5 sm:mt-6 w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={() => onCreateRoom('IPL_2027_MINI')}
              className="h-12 min-h-[48px] px-7 rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-xs sm:text-sm shadow-[0_6px_20px_rgba(240,120,45,0.28)] flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] cursor-pointer w-full sm:w-auto"
            >
              <span className="whitespace-nowrap tracking-wide">Start IPL 2027 Mini Auction</span>
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              aria-label="Join with Code"
              className="h-12 min-h-[48px] px-6 sm:px-7 rounded-full border border-[#E8DCD5] hover:border-[#F0782D] bg-white hover:bg-[#FFF1E6] text-[#292526] font-bold text-xs sm:text-sm flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer w-full sm:w-auto shadow-sm"
            >
              <span className="whitespace-nowrap tracking-wide">Join Auction</span>
            </button>
          </motion.div>

          {/* Format Switcher & Code Entry Quick Cue */}
          <motion.div
            variants={itemVariants}
            className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-[#6B6260]"
          >
            <button
              type="button"
              onClick={() => onCreateRoom()}
              className="inline-flex items-center gap-1.5 text-[#D9571E] hover:text-[#702326] font-semibold transition-colors cursor-pointer underline underline-offset-4 decoration-[#F0782D]/50 hover:decoration-[#702326]"
            >
              <span>Start Auction (All Formats: IPL Mega · PKL)</span>
            </button>
            <span className="text-[#E8DCD5]">•</span>
            <button
              type="button"
              onClick={onJoinRoom}
              className="text-[#6B6260] hover:text-[#292526] font-medium transition-colors cursor-pointer"
            >
              Join with Code
            </button>
          </motion.div>

          {/* Verified Config Specs Strip */}
          <motion.div
            variants={itemVariants}
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-[#6B6260] pt-4 sm:pt-5 w-full"
          >
            <span>{OFFICIAL_IPL_FRANCHISES.length} Official Franchises</span>
            <span className="text-[#E8DCD5]">·</span>
            <span>{IPL_2027_MINI_PLAYERS.length} Listed Players</span>
            <span className="text-[#E8DCD5]">·</span>
            <span>Up to {MAX_ROOM_PARTICIPANTS} Friends</span>
            <span className="text-[#E8DCD5] hidden md:inline">·</span>
            <span className="hidden md:inline">Virtual Money Only</span>
          </motion.div>
        </motion.div>

        {/* RIGHT CARD: PKL AUCTION */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: playerParallaxY }}
          initial={prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: 32 }}
          animate={{ opacity: 1, x: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.75, ease: EDITORIAL_EASE, delay: 0.08 }}
          className="hidden lg:flex w-full z-20"
        >
          <div className="group relative w-full rounded-2xl border border-[#E8DCD5] hover:border-[#F0782D] bg-white overflow-hidden shadow-[0_10px_28px_rgba(41,37,38,0.07)] transition-all duration-300 flex flex-col">
            {/* Clean Light SRH Card Header */}
            <div className="bg-[#FFE6D2]/75 border-b border-[#E8DCD5] px-4 py-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0782D] text-white text-[9.5px] font-extrabold uppercase tracking-wider">
                PKL Auction
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-600/25 bg-emerald-50 text-emerald-700 text-[9.5px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                <span>Live</span>
              </span>
            </div>

            {/* Card Body */}
            <div className="p-4 xl:p-5 flex flex-col flex-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D9571E] mb-1">
                Kabaddi · Pro Kabaddi
              </div>
              <h2 className="font-display text-xl xl:text-2xl font-black text-[#292526] tracking-tight leading-tight">
                PKL AUCTION
              </h2>
              <p className="text-[11.5px] xl:text-xs text-[#6B6260] mt-2 leading-relaxed">
                Draft elite raiders, corners, and covers across {PKL_FRANCHISES.length} Pro Kabaddi franchises for your Starting 7.
              </p>

              <div className="grid grid-cols-3 gap-1.5 mt-4 pt-3 border-t border-[#E8DCD5]">
                <div className="rounded-lg bg-[#FFF8F2] border border-[#E8DCD5] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#D9571E]">{ALL_PKL_PLAYERS.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#6B6260]">Players</div>
                </div>
                <div className="rounded-lg bg-[#FFF8F2] border border-[#E8DCD5] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#D9571E]">{PKL_FRANCHISES.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#6B6260]">Teams</div>
                </div>
                <div className="rounded-lg bg-[#FFF8F2] border border-[#E8DCD5] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#D9571E]">{formatCurrency(DEFAULT_PKL_ROOM_SETTINGS.purse)}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#6B6260]">Purse</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCreateRoom('PKL')}
                className="mt-4 w-full h-10 rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-xs flex items-center justify-center transition-all duration-200 cursor-pointer"
              >
                Explore Auction
              </button>
            </div>
          </div>
        </motion.div>

        {/* Tablet (< 1024px) Quick-Launch Cards so IPL 2027 Mega & PKL stay visible at all widths */}
        <div className="lg:hidden relative z-30 grid grid-cols-2 gap-3 w-full max-w-[540px] mx-auto px-4 pb-10">
          <button
            type="button"
            onClick={() => onCreateRoom('IPL_MEGA')}
            className="text-left rounded-xl border border-[#E8DCD5] bg-white p-3.5 flex items-center justify-between gap-2 shadow-sm hover:border-[#F0782D] transition-colors cursor-pointer"
          >
            <div>
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#D9571E]">Cricket</div>
              <div className="font-display text-base font-black text-[#292526] leading-tight mt-0.5">IPL 2027 Mega Auction</div>
              <div className="text-[10.5px] text-[#6B6260] mt-0.5">{ALL_PLAYERS.length} Players · {OFFICIAL_IPL_FRANCHISES.length} Teams</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onCreateRoom('PKL')}
            className="text-left rounded-xl border border-[#E8DCD5] bg-white p-3.5 flex items-center justify-between gap-2 shadow-sm hover:border-[#F0782D] transition-colors cursor-pointer"
          >
            <div>
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#D9571E]">Kabaddi</div>
              <div className="font-display text-base font-black text-[#292526] leading-tight mt-0.5">PKL Auction</div>
              <div className="text-[10.5px] text-[#6B6260] mt-0.5">{ALL_PKL_PLAYERS.length} Players · {PKL_FRANCHISES.length} Teams</div>
            </div>
          </button>
        </div>

        {/* Smooth Scroll Indicator */}
        <div
          className={`absolute bottom-3.5 left-1/2 -translate-x-1/2 z-40 transition-opacity duration-300 ${hasScrolled ? 'opacity-0 pointer-events-none' : 'opacity-80 hover:opacity-100'
            }`}
        >
          <button
            type="button"
            onClick={handleScrollDown}
            aria-label="Scroll to Explore Auction Experiences"
            className="flex flex-col items-center gap-1 text-[#C8C1C1] hover:text-[#F5BD18] transition-colors cursor-pointer group"
          >
            <span className="text-[9px] uppercase tracking-[0.26em] font-semibold">Explore</span>
            <div className="scroll-breathe flex flex-col items-center">
              <ChevronDown className="w-4 h-4 text-[#F5BD18]" />
            </div>
          </button>
        </div>
      </div>

      {/* =========================================================================
          3. DEDICATED MOBILE LAYOUT (Screen < 640px) — SRH Night Mobile Redesign
         ========================================================================= */}
      <div className="sm:hidden relative w-full bg-[#FFF8F2] z-20 px-4 pt-4 pb-5 flex flex-col gap-4">
        {/* 1. Personalized Welcome Panel */}
        <div className="relative overflow-hidden rounded-2xl border border-[#F0782D]/35 bg-[#FFE6D2]/65 p-4 shadow-sm">
          <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#D9571E] mb-1.5">
            SRH Orange Auction Arena
          </div>
          <h1 className="font-display text-[clamp(1.35rem,6vw,1.75rem)] font-black tracking-tight text-[#292526] leading-tight uppercase">
            WELCOME BACK,{' '}
            <span className="text-[#D9571E]">
              {(userName || 'MANAGER').toUpperCase()}
            </span>
          </h1>
          <p className="text-xs text-[#6B6260] mt-1 font-medium">
            Your auction arena is ready.
          </p>
        </div>

        {/* 2. START YOUR AUCTION Section + 2 Equally Sized Cards */}
        <div>
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#D9571E]">
              START YOUR AUCTION
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* IPL Mega Auction Card */}
            <button
              type="button"
              onClick={() => onCreateRoom('IPL_MEGA')}
              className="group text-left min-h-[112px] rounded-2xl border border-[#E8DCD5] bg-white hover:border-[#F0782D] p-3.5 flex flex-col justify-between shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#D9571E]">
                Cricket
              </div>
              <div className="mt-2">
                <div className="font-display text-base font-black text-[#292526] leading-tight">
                  IPL Mega Auction
                </div>
                <div className="text-[10.5px] font-semibold text-[#F0782D] mt-1">
                  Enter Arena
                </div>
              </div>
            </button>

            {/* PKL Auction Card */}
            <button
              type="button"
              onClick={() => onCreateRoom('PKL')}
              className="group text-left min-h-[112px] rounded-2xl border border-[#E8DCD5] bg-white hover:border-[#F0782D] p-3.5 flex flex-col justify-between shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#D9571E]">
                Kabaddi
              </div>
              <div className="mt-2">
                <div className="font-display text-base font-black text-[#292526] leading-tight">
                  PKL Auction
                </div>
                <div className="text-[10.5px] font-semibold text-[#F0782D] mt-1">
                  Enter Arena
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* 3. CREATE ROOM & JOIN ROOM Actions */}
        <div className="flex flex-col gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => onCreateRoom()}
            className="w-full min-h-[48px] rounded-full bg-[#F0782D] hover:bg-[#FF852E] text-white font-extrabold text-sm uppercase tracking-wider shadow-[0_6px_18px_rgba(240,120,45,0.25)] flex items-center justify-center active:scale-[0.98] transition-all cursor-pointer"
          >
            CREATE ROOM
          </button>

          <button
            type="button"
            onClick={onJoinRoom}
            className="w-full min-h-[48px] rounded-full border-[1.5px] border-[#F0782D] bg-white hover:bg-[#FFF1E6] text-[#D9571E] font-bold text-sm uppercase tracking-wider flex items-center justify-center active:scale-[0.98] transition-all cursor-pointer"
          >
            JOIN ROOM
          </button>
        </div>
      </div>
    </section>
  );
};
