'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  Zap,
  Users,
  Radio,
  ShieldCheck,
  Shield,
  ChevronDown,
  ArrowRight,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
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
      className="relative w-full overflow-hidden bg-[#060609] min-h-[540px] sm:min-h-[620px] lg:min-h-[680px] h-[calc(100dvh-102px)] sm:h-[calc(100dvh-var(--nav-height,64px)-18px)] max-h-[860px] flex flex-col justify-center"
    >
      {/* Top metallic hairline accent */}
      <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-[#D6B65D]/75 via-[#F3D88B]/55 via-55% to-purple-500/60 z-30 pointer-events-none" />

      {/* =========================================================================
          1. CINEMATIC STADIUM FLOODLIGHT & AMBIENT DEPTH LAYER (z-0 to z-10)
         ========================================================================= */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: bgParallaxY }}
        className="absolute inset-0 pointer-events-none select-none overflow-hidden z-0"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-[#09090D] via-[#060609] to-[#08080C]" />

        {/* Overhead Stadium Floodlight Cones */}
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full opacity-55 blur-[120px] ambient-drift"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(214,182,93,0.22) 0%, rgba(214,182,93,0.06) 45%, transparent 75%)',
          }}
        />

        {/* Left Edge Cricket Stadium Floodlight Wing */}
        <div className="hidden sm:block absolute left-0 top-0 bottom-0 w-[46%] max-w-[840px] z-10">
          <Image
            src="/images/hero-left-stadium.webp"
            alt=""
            aria-hidden="true"
            fill
            priority
            sizes="(max-width: 1024px) 50vw, 840px"
            className="object-cover object-left opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/15 via-[#060609]/35 to-[#060609]" />
          <div className="ambient-drift absolute left-8 top-8 w-80 h-80 rounded-full bg-[#D6B65D]/20 blur-[100px]" />
        </div>

        {/* Right Edge Kabaddi Arena Floodlight Wing */}
        <div className="hidden sm:block absolute right-0 top-0 bottom-0 w-[46%] max-w-[840px] z-10">
          <Image
            src="/images/hero-right-arena.webp"
            alt=""
            aria-hidden="true"
            fill
            priority
            sizes="(max-width: 1024px) 50vw, 840px"
            className="object-cover object-right opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-purple-600/15 via-[#060609]/40 to-[#060609]" />
          <div
            className="ambient-drift absolute right-8 top-10 w-80 h-80 rounded-full bg-purple-600/18 blur-[105px]"
            style={{ animationDelay: '-5s' }}
          />
        </div>

        {/* Subtle Architectural Stadium Grid & Center Vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(6,6,9,0.92)_28%,_rgba(6,6,9,0.45)_62%,_transparent_88%)] z-10" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060609] via-transparent to-[#060609]/45 z-10" />
      </motion.div>

      {/* =========================================================================
          2. DESKTOP & TABLET LAYOUT (lg+: 3-column Left IPL Mega Card | Center Hero | Right PKL Card)
         ========================================================================= */}
      <div className="hidden sm:grid relative w-full max-w-[1480px] 2xl:max-w-[1680px] h-full mx-auto grid-cols-1 lg:grid-cols-[minmax(250px,315px)_1fr_minmax(250px,315px)] xl:grid-cols-[minmax(280px,340px)_1fr_minmax(280px,340px)] items-center gap-5 xl:gap-8 z-20 px-5 xl:px-8">

        {/* LEFT CARD: IPL 2027 MEGA AUCTION (replaces cricket player cutout image) */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: playerParallaxY }}
          initial={prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -32 }}
          animate={{ opacity: 1, x: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.75, ease: EDITORIAL_EASE }}
          className="hidden lg:flex w-full z-20"
        >
          <div className="group relative w-full rounded-2xl border border-[#D6B65D]/45 hover:border-[#F3D88B]/85 bg-[#0E0F13]/92 backdrop-blur-md overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.55)] hover:shadow-[0_22px_58px_rgba(214,182,93,0.18)] transition-all duration-300 flex flex-col">
            {/* Header Stadium Strip */}
            <div className="relative h-28 w-full overflow-hidden">
              <Image
                src="/images/hero-left-stadium.webp"
                alt="Cricket stadium floodlights"
                fill
                priority
                sizes="340px"
                className="object-cover opacity-55 group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0E0F13]/30 via-[#151108]/70 to-[#0E0F13]" />
              <div className="relative z-10 flex items-center justify-between gap-2 p-3.5">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-amber-400/45 bg-amber-400/15 text-amber-200 text-[9.5px] font-extrabold uppercase tracking-wider">
                  <span>IPL Mega</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 text-[9.5px] font-bold">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Live</span>
                </span>
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center pt-5 pointer-events-none select-none z-0"
              >
                <span className="font-display text-[3.5rem] xl:text-[4.25rem] font-black tracking-[0.06em] leading-[0.85] bg-gradient-to-b from-[#FFF0B8] via-[#E6C96F] to-[#9E7823] bg-clip-text text-transparent opacity-90 drop-shadow-[0_6px_20px_rgba(214,182,93,0.3)]">
                  IPL
                </span>
              </div>
            </div>

            {/* Card Body */}
            <div className="p-4 xl:p-5 pt-2 flex flex-col flex-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D6B65D] mb-1">
                Cricket · 2027 Edition
              </div>
              <h2 className="font-display text-xl xl:text-2xl font-black text-[#F4F0E6] tracking-tight leading-tight">
                IPL 2027 MEGA AUCTION
              </h2>
              <p className="text-[11.5px] xl:text-xs text-[#A6A29A] mt-2 leading-relaxed">
                Full-scale mega auction with franchise jerseys, complete player pool, and strategic purse bidding.
              </p>

              <div className="grid grid-cols-3 gap-1.5 mt-4 pt-3 border-t border-white/10">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#F3D88B]">{ALL_PLAYERS.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#8E8A81]">Players</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#F3D88B]">{OFFICIAL_IPL_FRANCHISES.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#8E8A81]">Teams</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-[#F3D88B]">{formatCurrency(DEFAULT_ROOM_SETTINGS.purse)}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#8E8A81]">Purse</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCreateRoom('IPL_MEGA')}
                className="mt-4 w-full h-10 rounded-full border border-[#D6B65D]/45 bg-[#1B1811] hover:bg-[#D6B65D] text-[#F4F0E6] hover:text-[#141007] font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer"
              >
                <span>Explore Auction</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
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
          {/* Featured Auction Badge with Gold Metallic Shimmer */}
          <motion.div variants={itemVariants} className="mb-3 sm:mb-4">
            <div className="relative overflow-hidden inline-flex items-center gap-2 rounded-full border border-[#D6B65D]/55 bg-[#12100B]/90 backdrop-blur-md px-4 py-1.5 shadow-[0_6px_28px_rgba(214,182,93,0.18)]">
              <span
                aria-hidden="true"
                className="gold-shimmer-sheen pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-[#F7E39F]/35 to-transparent"
              />

              <span className="text-[#F3D88B] font-extrabold text-[10px] sm:text-[11px] tracking-[0.22em] uppercase">
                FEATURED AUCTION
              </span>
              <span className="h-3 w-px bg-[#D6B65D]/35" />
              <span className="font-mono font-black text-[11px] sm:text-xs text-[#090805] bg-gradient-to-r from-[#F3D88B] to-[#D6B65D] px-2 py-0.5 rounded-full tracking-wider">
                2027
              </span>
            </div>
          </motion.div>

          {/* Featured Event Eyebrow */}
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-bold uppercase tracking-[0.26em] text-[#D6B65D] mb-2"
          >
            <span className="w-5 h-px bg-gradient-to-r from-transparent to-[#D6B65D]/70" />
            <span>
              IPL <span className="text-[#F7E39F] font-black text-sm sm:text-base">2027</span> MINI AUCTION
            </span>
            <span className="w-5 h-px bg-gradient-to-l from-transparent to-[#D6B65D]/70" />
          </motion.div>

          {/* Editorial Headline (Staggered Reveal) */}
          <motion.h1
            variants={itemVariants}
            className="font-display font-bold tracking-tight text-[#F4F0E6] text-[clamp(2.25rem,4.1vw,4.15rem)] leading-[0.98] text-center"
          >
            <span className="block">BUILD YOUR</span>
            <span className="block mt-1 bg-gradient-to-r from-[#F6E2A2] via-[#D6B65D] to-[#C29B3E] bg-clip-text text-transparent italic pe-1.5 drop-shadow-[0_4px_22px_rgba(214,182,93,0.28)]">
              ULTIMATE SQUAD
            </span>
          </motion.h1>

          {/* Supporting Description */}
          <motion.p
            variants={itemVariants}
            className="mt-3.5 sm:mt-4 text-[13.5px] sm:text-[15px] text-[#B8B4AA] max-w-md lg:max-w-lg leading-relaxed font-normal"
          >
            Step into the <span className="text-[#F4F0E6] font-semibold">IPL 2027 Mini Auction</span> — bid live with friends across real-time multiplayer rooms, manage your franchise purse, and compete across IPL &amp; PKL.
          </motion.p>

          {/* Primary & Secondary CTAs */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-5 sm:mt-6 w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={() => onCreateRoom('IPL_2027_MINI')}
              className="group relative overflow-hidden h-12 min-h-[48px] px-7 rounded-full bg-gradient-to-r from-[#E6C96F] via-[#D6B65D] to-[#C49D3D] hover:brightness-105 text-[#141007] font-extrabold text-xs sm:text-sm shadow-[0_8px_30px_rgba(214,182,93,0.32)] hover:shadow-[0_12px_36px_rgba(214,182,93,0.46)] flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] cursor-pointer w-full sm:w-auto"
            >
              <Zap className="w-4 h-4 fill-current shrink-0" />
              <span className="whitespace-nowrap tracking-wide">Start IPL 2027 Mini Auction</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              aria-label="Join with Code"
              className="h-12 min-h-[48px] px-6 sm:px-7 rounded-full border border-[#D6B65D]/35 hover:border-[#D6B65D]/75 bg-[#111216]/90 hover:bg-[#191A20] text-[#F4F0E6] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer backdrop-blur-md w-full sm:w-auto shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
            >
              <Users className="w-4 h-4 text-[#D6B65D] shrink-0" />
              <span className="whitespace-nowrap tracking-wide">Join Auction</span>
            </button>
          </motion.div>

          {/* Format Switcher & Code Entry Quick Cue */}
          <motion.div
            variants={itemVariants}
            className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-[#8E8A81]"
          >
            <button
              type="button"
              onClick={() => onCreateRoom()}
              className="inline-flex items-center gap-1.5 text-[#D6B65D]/90 hover:text-[#F3D88B] font-semibold transition-colors cursor-pointer underline underline-offset-4 decoration-[#D6B65D]/35 hover:decoration-[#F3D88B]"
            >
              <span>Start Auction (All Formats: IPL Mega · PKL)</span>
            </button>
            <span className="text-white/20">•</span>
            <button
              type="button"
              onClick={onJoinRoom}
              className="text-[#A6A29A] hover:text-[#F4F0E6] transition-colors cursor-pointer"
            >
              Join with Code
            </button>
          </motion.div>

          {/* Verified Config Specs Strip */}
          <motion.div
            variants={itemVariants}
            className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-[11px] text-[#9A968D] pt-4 sm:pt-5 w-full"
          >
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#D6B65D] shrink-0" />
              <span>{OFFICIAL_IPL_FRANCHISES.length} Official Franchises</span>
            </span>
            <span className="text-white/20">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#D6B65D] shrink-0" />
              <span>{IPL_2027_MINI_PLAYERS.length} Listed Players</span>
            </span>
            <span className="text-white/20">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-purple-400/90 shrink-0" />
              <span>Up to {MAX_ROOM_PARTICIPANTS} Friends</span>
            </span>
            <span className="text-white/20 hidden md:inline">·</span>
            <span className="hidden md:inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/90 shrink-0" />
              <span>Virtual Money Only</span>
            </span>
          </motion.div>
        </motion.div>

        {/* RIGHT CARD: PKL AUCTION (replaces kabaddi player cutout image) */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: playerParallaxY }}
          initial={prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: 32 }}
          animate={{ opacity: 1, x: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.75, ease: EDITORIAL_EASE, delay: 0.08 }}
          className="hidden lg:flex w-full z-20"
        >
          <div className="group relative w-full rounded-2xl border border-purple-500/45 hover:border-purple-400/85 bg-[#0E0F13]/92 backdrop-blur-md overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.55)] hover:shadow-[0_22px_58px_rgba(168,85,247,0.2)] transition-all duration-300 flex flex-col">
            {/* Header Arena Strip */}
            <div className="relative h-28 w-full overflow-hidden">
              <Image
                src="/images/hero-right-arena.webp"
                alt="Pro Kabaddi arena lights"
                fill
                priority
                sizes="340px"
                className="object-cover opacity-55 group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0E0F13]/30 via-[#150C20]/70 to-[#0E0F13]" />
              <div className="relative z-10 flex items-center justify-between gap-2 p-3.5">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-purple-400/45 bg-purple-500/15 text-purple-200 text-[9.5px] font-extrabold uppercase tracking-wider">
                  <span>PKL Auction</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 text-[9.5px] font-bold">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Live</span>
                </span>
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center pt-5 pointer-events-none select-none z-0"
              >
                <span className="font-display text-[3.5rem] xl:text-[4.25rem] font-black tracking-[0.06em] leading-[0.85] bg-gradient-to-b from-[#F3E8FF] via-[#C084FC] to-[#7E22CE] bg-clip-text text-transparent opacity-90 drop-shadow-[0_6px_20px_rgba(168,85,247,0.35)]">
                  PKL
                </span>
              </div>
            </div>

            {/* Card Body */}
            <div className="p-4 xl:p-5 pt-2 flex flex-col flex-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-purple-300 mb-1">
                Kabaddi · Pro Kabaddi
              </div>
              <h2 className="font-display text-xl xl:text-2xl font-black text-[#F4F0E6] tracking-tight leading-tight">
                PKL AUCTION
              </h2>
              <p className="text-[11.5px] xl:text-xs text-[#A6A29A] mt-2 leading-relaxed">
                Draft elite raiders, corners, and covers across {PKL_FRANCHISES.length} Pro Kabaddi franchises for your Starting 7.
              </p>

              <div className="grid grid-cols-3 gap-1.5 mt-4 pt-3 border-t border-white/10">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-purple-300">{ALL_PKL_PLAYERS.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#8E8A81]">Players</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-purple-300">{PKL_FRANCHISES.length}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#8E8A81]">Teams</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] py-1.5 px-1 text-center">
                  <div className="font-display text-sm font-black text-purple-300">{formatCurrency(DEFAULT_PKL_ROOM_SETTINGS.purse)}</div>
                  <div className="text-[8.5px] uppercase tracking-wider text-[#8E8A81]">Purse</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCreateRoom('PKL')}
                className="mt-4 w-full h-10 rounded-full bg-purple-600/90 hover:bg-purple-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer"
              >
                <span>Explore Auction</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </motion.div>

        {/* Tablet (< 1024px) Quick-Launch Cards so IPL 2027 Mega & PKL stay visible at all widths */}
        <div className="lg:hidden relative z-30 grid grid-cols-2 gap-3 w-full max-w-[540px] mx-auto px-4 pb-10">
          <button
            type="button"
            onClick={() => onCreateRoom('IPL_MEGA')}
            className="text-left rounded-xl border border-[#D6B65D]/45 bg-[#0E0F13]/92 p-3.5 flex items-center justify-between gap-2 shadow-lg hover:border-[#F3D88B] transition-colors cursor-pointer"
          >
            <div>
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#D6B65D]">Cricket</div>
              <div className="font-display text-base font-black text-[#F4F0E6] leading-tight mt-0.5">IPL 2027 Mega Auction</div>
              <div className="text-[10.5px] text-[#A6A29A] mt-0.5">{ALL_PLAYERS.length} Players · {OFFICIAL_IPL_FRANCHISES.length} Teams</div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#D6B65D] shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => onCreateRoom('PKL')}
            className="text-left rounded-xl border border-purple-500/45 bg-[#0E0F13]/92 p-3.5 flex items-center justify-between gap-2 shadow-lg hover:border-purple-400 transition-colors cursor-pointer"
          >
            <div>
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-purple-300">Kabaddi</div>
              <div className="font-display text-base font-black text-[#F4F0E6] leading-tight mt-0.5">PKL Auction</div>
              <div className="text-[10.5px] text-[#A6A29A] mt-0.5">{ALL_PKL_PLAYERS.length} Players · {PKL_FRANCHISES.length} Teams</div>
            </div>
            <ArrowRight className="w-4 h-4 text-purple-300 shrink-0" />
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
            className="flex flex-col items-center gap-1 text-[#A6A29A] hover:text-[#F3D88B] transition-colors cursor-pointer group"
          >
            <span className="text-[9px] uppercase tracking-[0.26em] font-semibold">Explore</span>
            <div className="scroll-breathe flex flex-col items-center">
              <ChevronDown className="w-4 h-4 text-[#D6B65D]" />
            </div>
          </button>
        </div>
      </div>

      {/* =========================================================================
          3. DEDICATED MOBILE LAYOUT (Screen < 640px)
         ========================================================================= */}
      <div className="sm:hidden relative w-full h-full flex flex-col justify-between overflow-hidden z-20 px-4 pt-3 pb-[calc(4.4rem+env(safe-area-inset-bottom,0px))]">

        {/* TOP: Featured Badge + 2027 Callout + Headline */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="relative z-30 w-full shrink-0 flex flex-col items-center text-center"
        >
          <motion.div variants={itemVariants} className="mb-1.5">
            <div className="relative overflow-hidden inline-flex items-center gap-1.5 rounded-full border border-[#D6B65D]/55 bg-[#12100B]/95 px-3 py-1 shadow-[0_4px_18px_rgba(214,182,93,0.18)]">
              <span
                aria-hidden="true"
                className="gold-shimmer-sheen pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-transparent via-[#F7E39F]/35 to-transparent"
              />
              <Sparkles className="w-3 h-3 text-[#E8C96D] shrink-0" />
              <span className="text-[#F3D88B] font-extrabold text-[9.5px] tracking-[0.18em] uppercase">
                FEATURED AUCTION
              </span>
              <span className="font-mono font-black text-[10px] text-[#090805] bg-[#E8C96D] px-1.5 py-0.2 rounded-full">
                2027
              </span>
            </div>
          </motion.div>

          <motion.p
            variants={itemVariants}
            className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#D6B65D] mb-1"
          >
            IPL <span className="text-[#F7E39F] text-xs font-black">2027</span> MINI AUCTION
          </motion.p>

          <motion.h1
            variants={itemVariants}
            className="font-display font-bold tracking-tight text-[#F4F0E6] text-[clamp(1.65rem,7.2vw,2.35rem)] leading-[1.02] text-center"
          >
            <span className="block">BUILD YOUR</span>
            <span className="block mt-0.5 bg-gradient-to-r from-[#F6E2A2] via-[#D6B65D] to-[#C29B3E] bg-clip-text text-transparent italic pe-2">
              ULTIMATE SQUAD
            </span>
          </motion.h1>
        </motion.div>

        {/* MIDDLE: Quick-Launch IPL 2027 Mega & PKL Auction Cards (replaces hero cutout images) */}
        <div className="relative w-full grid grid-cols-2 gap-2.5 my-3 z-20">
          <button
            type="button"
            onClick={() => onCreateRoom('IPL_MEGA')}
            className="text-left rounded-xl border border-[#D6B65D]/45 bg-[#0E0F13]/95 p-3 flex flex-col justify-between shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <span className="inline-flex items-center text-[9px] font-extrabold uppercase tracking-wider text-[#D6B65D]">
                <span>IPL Mega</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D6B65D] shrink-0" />
            </div>
            <div className="font-display text-sm font-black text-[#F4F0E6] leading-tight">
              IPL 2027 Mega Auction
            </div>
            <div className="text-[10px] text-[#A6A29A] mt-1">
              {ALL_PLAYERS.length} Players · {OFFICIAL_IPL_FRANCHISES.length} Teams
            </div>
          </button>

          <button
            type="button"
            onClick={() => onCreateRoom('PKL')}
            className="text-left rounded-xl border border-purple-500/45 bg-[#0E0F13]/95 p-3 flex flex-col justify-between shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <span className="inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider text-purple-300">
                <Zap className="w-3 h-3 shrink-0" />
                <span>PKL</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-purple-300 shrink-0" />
            </div>
            <div className="font-display text-sm font-black text-[#F4F0E6] leading-tight">
              PKL Auction
            </div>
            <div className="text-[10px] text-[#A6A29A] mt-1">
              {ALL_PKL_PLAYERS.length} Players · {PKL_FRANCHISES.length} Teams
            </div>
          </button>
        </div>

        {/* BOTTOM: Supporting Copy, Primary & Secondary CTAs, Config Facts */}
        <div className="relative z-30 w-full shrink-0 flex flex-col items-center max-w-[360px] mx-auto">
          <p className="text-[12px] text-[#B8B4AA] max-w-[330px] leading-snug text-center mb-2.5">
            Real-time multiplayer bidding for <span className="text-[#F4F0E6] font-semibold">IPL 2027 Mini</span>, IPL Mega &amp; PKL.
          </p>

          <div className="w-full flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onCreateRoom('IPL_2027_MINI')}
              className="w-full h-12 min-h-[48px] rounded-full bg-gradient-to-r from-[#E6C96F] via-[#D6B65D] to-[#C49D3D] text-[#141007] font-black text-[13px] shadow-[0_6px_22px_rgba(214,182,93,0.3)] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-current shrink-0" />
              <span>Start IPL 2027 Mini Auction</span>
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              aria-label="Join with Code"
              className="w-full h-11 min-h-[44px] rounded-full border border-[#D6B65D]/40 bg-[#111216]/95 text-[#F4F0E6] font-bold text-[13px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#D6B65D] shrink-0" />
              <span>Join Auction</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-3 mt-2 text-[10.5px] text-[#9A968D]">
            <button
              type="button"
              onClick={() => onCreateRoom()}
              className="text-[#D6B65D] font-semibold underline underline-offset-2 cursor-pointer"
            >
              Start Auction (All Formats)
            </button>
            <span className="text-white/20">•</span>
            <button type="button" onClick={onJoinRoom} className="hover:text-white cursor-pointer">
              Join with Code
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 w-full mt-2">
            <div className="flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg bg-white/[0.03] border border-white/10 text-[10px] text-[#B8B4AA]">
              <Shield className="w-3 h-3 text-[#D6B65D] shrink-0" />
              <span className="truncate">{OFFICIAL_IPL_FRANCHISES.length} Franchises</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg bg-white/[0.03] border border-white/10 text-[10px] text-[#B8B4AA]">
              <Radio className="w-3 h-3 text-[#D6B65D] shrink-0" />
              <span className="truncate">{IPL_2027_MINI_PLAYERS.length} Listed Players</span>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
