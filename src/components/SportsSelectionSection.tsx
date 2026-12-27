'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  AUCTION_FORMAT_METADATA,
  DEFAULT_PKL_ROOM_SETTINGS,
  DEFAULT_ROOM_SETTINGS,
  OFFICIAL_IPL_FRANCHISES,
  formatCurrency,
} from '@/shared/constants';
import { PKL_FRANCHISES } from '@/shared/pkl-player-data';
import {
  IPL_2027_MINI_AUCTION_SETS,
  IPL_2027_MINI_PLAYERS,
} from '@/shared/ipl-2027-mini-data';
import { AuctionFormat } from '@/shared/types';

interface SportsSelectionSectionProps {
  iplPlayerCount: number;
  pklPlayerCount: number;
  onEnterArena: (format: AuctionFormat) => void;
}

interface ExperienceCardConfig {
  format: AuctionFormat;
  categoryLabel: string;
  title: string;
  configTag: string;
  description: string;
  bgImage: string;
  bgAlt: string;
  isFeatured: boolean;
  isAvailable: boolean;
  statusLabel: string;
  theme: 'amber' | 'gold-featured' | 'purple';
  metrics: { label: string; value: string }[];
}

export const SportsSelectionSection: React.FC<SportsSelectionSectionProps> = ({
  iplPlayerCount = 274,
  pklPlayerCount = 235,
  onEnterArena,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [activeIndex, setActiveIndex] = useState(1); // Spotlight 2027 Featured card by default
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const dragState = useRef({
    active: false,
    startX: 0,
    scrollLeft: 0,
    movedDistance: 0,
  });

  // Derive availability and specifications directly from application config
  const cards: ExperienceCardConfig[] = [
    {
      format: 'IPL_MEGA',
      categoryLabel: 'Cricket · Custom Franchises',
      title: 'IPL MEGA AUCTION',
      configTag: AUCTION_FORMAT_METADATA.IPL_MEGA?.label || 'IPL Mega Auction',
      description:
        'Host a full-scale IPL Mega Auction room with custom team identities, full player pool control, and strategic purse management.',
      bgImage: '/images/hero-left-stadium.webp',
      bgAlt: 'Cricket floodlit stadium backdrop',
      isFeatured: false,
      isAvailable: Boolean(AUCTION_FORMAT_METADATA.IPL_MEGA),
      statusLabel: AUCTION_FORMAT_METADATA.IPL_MEGA ? 'Available · Live Rooms' : 'Coming Soon',
      theme: 'amber',
      metrics: [
        { label: 'Player Pool', value: `${iplPlayerCount}` },
        { label: 'Teams', value: 'Custom' },
        { label: 'Default Purse', value: formatCurrency(DEFAULT_ROOM_SETTINGS.purse) },
      ],
    },
    {
      format: 'IPL_2027_MINI',
      categoryLabel: 'IPL 2027 MINI AUCTION',
      title: 'IPL MINI AUCTION — 2027 FEATURED',
      configTag: '2027 FEATURED EDITION',
      description:
        'The premier 2027 auction experience. Claim one of the 10 official IPL franchises with 1 manager per team and bid from the 282-player list.',
      bgImage: '/images/hero-left-stadium.webp',
      bgAlt: 'IPL 2027 Mini Auction stadium lights',
      isFeatured: true,
      isAvailable: Boolean(AUCTION_FORMAT_METADATA.IPL_2027_MINI),
      statusLabel: AUCTION_FORMAT_METADATA.IPL_2027_MINI ? 'Featured · Live Rooms' : 'Coming Soon',
      theme: 'gold-featured',
      metrics: [
        { label: 'Listed Players', value: `${IPL_2027_MINI_PLAYERS.length}` },
        { label: 'Franchises', value: `${OFFICIAL_IPL_FRANCHISES.length} Official` },
        { label: 'Auction Sets', value: `${IPL_2027_MINI_AUCTION_SETS.length} Sets` },
      ],
    },
    {
      format: 'PKL',
      categoryLabel: 'PKL AUCTION · PRO KABADDI',
      title: 'PKL MEGA AUCTION',
      configTag: AUCTION_FORMAT_METADATA.PKL?.label || 'PKL Auction',
      description:
        'Step onto the mat across 12 Pro Kabaddi franchises. Draft elite raiders, corners, and covers to assemble your Starting 7.',
      bgImage: '/images/hero-right-arena.webp',
      bgAlt: 'Pro Kabaddi arena backdrop',
      isFeatured: false,
      isAvailable: Boolean(AUCTION_FORMAT_METADATA.PKL),
      statusLabel: AUCTION_FORMAT_METADATA.PKL ? 'Available · Live Rooms' : 'Coming Soon',
      theme: 'purple',
      metrics: [
        { label: 'Player Pool', value: `${pklPlayerCount}` },
        { label: 'Franchises', value: `${PKL_FRANCHISES.length}` },
        { label: 'Default Purse', value: formatCurrency(DEFAULT_PKL_ROOM_SETTINGS.purse) },
      ],
    },
  ];

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const scrollToCard = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      const container = trackRef.current;
      const card = cardRefs.current[index];
      if (!container || !card) return;

      const targetLeft =
        card.offsetLeft - (container.clientWidth - card.clientWidth) / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: prefersReducedMotion ? 'auto' : behavior,
      });
      setActiveIndex(index);
    },
    [prefersReducedMotion]
  );

  // On mobile/tablet (< 1024px) center the 2027 Featured card on mount; on desktop start at 0 so Card 1 & Featured Card 2 are fully visible without clipping
  useEffect(() => {
    const container = trackRef.current;
    const featuredCard = cardRefs.current[1];
    if (!container || !featuredCard) return;
    if (window.innerWidth < 1024) {
      const targetLeft =
        featuredCard.offsetLeft - (container.clientWidth - featuredCard.clientWidth) / 2;
      container.scrollLeft = Math.max(0, targetLeft);
      setActiveIndex(1);
    } else {
      container.scrollLeft = 0;
      setActiveIndex(1);
    }
  }, []);

  // Track active card while scrolling manually or via swipe
  const handleScroll = useCallback(() => {
    const container = trackRef.current;
    if (!container) return;
    const center = container.scrollLeft + container.clientWidth / 2;
    let closestIdx = 0;
    let minDistance = Infinity;
    cardRefs.current.forEach((card, idx) => {
      if (!card) return;
      const cardCenter = card.offsetLeft + card.clientWidth / 2;
      const dist = Math.abs(cardCenter - center);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = idx;
      }
    });
    setActiveIndex(closestIdx);
  }, []);

  // Subtle auto-scrolling that pauses on hover, focus, drag, touch, or reduced motion
  useEffect(() => {
    if (prefersReducedMotion || isPaused || isDragging) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % cards.length;
        scrollToCard(next, 'smooth');
        return next;
      });
    }, 5500);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, isPaused, isDragging, cards.length, scrollToCard]);

  const handlePrev = () => {
    const nextIdx = (activeIndex - 1 + cards.length) % cards.length;
    scrollToCard(nextIdx, 'smooth');
  };

  const handleNext = () => {
    const nextIdx = (activeIndex + 1) % cards.length;
    scrollToCard(nextIdx, 'smooth');
  };

  // Mouse drag handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const container = trackRef.current;
    if (!container) return;
    dragState.current = {
      active: true,
      startX: e.pageX - container.offsetLeft,
      scrollLeft: container.scrollLeft,
      movedDistance: 0,
    };
    setIsDragging(true);
    setIsPaused(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return;
    const container = trackRef.current;
    if (!container) return;
    e.preventDefault();
    const x = e.pageX - container.offsetLeft;
    const delta = x - dragState.current.startX;
    dragState.current.movedDistance = Math.max(
      dragState.current.movedDistance,
      Math.abs(delta)
    );
    container.scrollLeft = dragState.current.scrollLeft - delta * 1.15;
  };

  const stopMouseDrag = () => {
    if (!dragState.current.active) return;
    dragState.current.active = false;
    setIsDragging(false);
  };

  const handleCardActivate = (card: ExperienceCardConfig) => {
    if (dragState.current.movedDistance > 10) {
      dragState.current.movedDistance = 0;
      return;
    }
    if (!card.isAvailable) return;
    onEnterArena(card.format);
  };

  return (
    <section
      id="arenas"
      aria-label="Explore Auction Experiences"
      className="relative w-full py-12 sm:py-16 lg:py-20 overflow-hidden bg-[#08080B]"
    >
      {/* Subtle architectural background glow behind featured card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[620px] h-[360px] rounded-full bg-[#D6B65D]/[0.06] blur-[120px]"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header + Desktop Arrow Controls */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6B65D]/35 bg-[#D6B65D]/10 px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-[#D6B65D] mb-2.5">
              <span>Live Auction Formats</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-[#F4F0E6]">
              EXPLORE AUCTION EXPERIENCES
            </h2>
            <p className="text-xs sm:text-sm text-[#A6A29A] mt-2 max-w-xl leading-relaxed">
              Swipe, drag, or browse each live format. Select the{' '}
              <span className="text-[#F3D88B] font-semibold">IPL 2027 Mini Auction</span> or
              launch IPL Mega and PKL rooms directly.
            </p>
          </div>

          {/* Arrow Navigation Controls */}
          <div className="flex items-center gap-2.5 self-start sm:self-end shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous auction experience"
              className="w-10 h-10 rounded-full border border-white/15 bg-[#121318] hover:border-[#D6B65D]/60 hover:bg-[#1A1B21] text-[#F4F0E6] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next auction experience"
              className="w-10 h-10 rounded-full border border-white/15 bg-[#121318] hover:border-[#D6B65D]/60 hover:bg-[#1A1B21] text-[#F4F0E6] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Carousel Track */}
      <div
        className="relative max-w-7xl mx-auto"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => {
          stopMouseDrag();
          setIsPaused(false);
        }}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
      >
        <div
          ref={trackRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="Auction formats carousel"
          onScroll={handleScroll}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={stopMouseDrag}
          onMouseLeave={stopMouseDrag}
          className={`no-scrollbar flex items-stretch gap-4 sm:gap-6 overflow-x-auto px-4 sm:px-6 lg:px-8 pb-4 select-none touch-pan-x ${
            isDragging ? 'cursor-grabbing snap-none' : 'cursor-grab snap-x snap-mandatory scroll-smooth'
          }`}
        >
          {cards.map((card, index) => {
            const isGoldFeatured = card.theme === 'gold-featured';
            const isPurple = card.theme === 'purple';

            const borderStyle = isGoldFeatured
              ? 'border-[#D6B65D]/70 hover:border-[#F3D88B] shadow-[0_18px_55px_rgba(214,182,93,0.18)]'
              : isPurple
                ? 'border-purple-500/40 hover:border-purple-400/80 shadow-[0_14px_40px_rgba(0,0,0,0.45)]'
                : 'border-amber-500/35 hover:border-amber-400/75 shadow-[0_14px_40px_rgba(0,0,0,0.45)]';

            const badgeStyle = isGoldFeatured
              ? 'border-[#F3D88B]/60 bg-gradient-to-r from-[#E6C96F] to-[#D6B65D] text-[#141007]'
              : isPurple
                ? 'border-purple-400/40 bg-purple-500/15 text-purple-200'
                : 'border-amber-400/40 bg-amber-400/12 text-amber-200';

            const ctaStyle = isGoldFeatured
              ? 'bg-gradient-to-r from-[#E6C96F] via-[#D6B65D] to-[#C49D3D] text-[#141007] shadow-[0_8px_24px_rgba(214,182,93,0.3)] hover:brightness-105'
              : isPurple
                ? 'bg-purple-600/90 hover:bg-purple-500 text-white'
                : 'bg-[#1D1E24] hover:bg-[#D6B65D] text-[#F4F0E6] hover:text-[#141007] border border-[#D6B65D]/40';

            return (
              <div
                key={card.format}
                ref={(el) => {
                  cardRefs.current[index] = el;
                }}
                className={`snap-center shrink-0 w-[85vw] max-w-[360px] sm:w-[410px] sm:max-w-none lg:w-[460px] xl:w-[490px] group relative rounded-2xl border ${borderStyle} bg-[#0E0F13] overflow-hidden transition-all duration-300 flex flex-col justify-between`}
              >
                {/* Card Background Photo + Editorial Scrim */}
                <div className="relative h-44 sm:h-48 w-full overflow-hidden">
                  <Image
                    src={card.bgImage}
                    alt={card.bgAlt}
                    fill
                    sizes="(max-width: 640px) 85vw, 490px"
                    className="object-cover opacity-50 group-hover:scale-105 transition-transform duration-700 pointer-events-none"
                    draggable={false}
                  />
                  <div
                    className={`absolute inset-0 ${
                      isGoldFeatured
                        ? 'bg-gradient-to-b from-[#0E0F13]/35 via-[#14110A]/75 to-[#0E0F13]'
                        : isPurple
                          ? 'bg-gradient-to-b from-[#0E0F13]/35 via-[#130D1C]/75 to-[#0E0F13]'
                          : 'bg-gradient-to-b from-[#0E0F13]/35 via-[#11100C]/75 to-[#0E0F13]'
                    }`}
                  />

                  {/* Featured Gold Corner Sheen */}
                  {isGoldFeatured && (
                    <div
                      aria-hidden="true"
                      className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#D6B65D]/25 blur-3xl pointer-events-none"
                    />
                  )}

                  {/* Top Row: Category Badge + Live Availability Status */}
                  <div className="relative z-10 flex items-center justify-between gap-2 p-4 sm:p-5">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${badgeStyle}`}
                    >
                      <span>{card.configTag}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur-md ${
                        card.isAvailable
                          ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/15 bg-white/5 text-[#A6A29A]'
                      }`}
                    >
                      {card.isAvailable ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="w-3 h-3 shrink-0" />
                      )}
                      <span>{card.statusLabel}</span>
                    </span>
                  </div>

                  {/* Bold oversized IPL / PKL display mark filling the header backdrop */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center pt-6 pointer-events-none select-none z-0"
                  >
                    <span
                      className={`font-display text-[4.75rem] sm:text-[5.5rem] font-black tracking-[0.06em] leading-[0.82] bg-clip-text text-transparent opacity-90 ${
                        isPurple
                          ? 'bg-gradient-to-b from-[#F3E8FF] via-[#C084FC] to-[#7E22CE] drop-shadow-[0_8px_26px_rgba(168,85,247,0.35)]'
                          : 'bg-gradient-to-b from-[#FFF0B8] via-[#E6C96F] to-[#9E7823] drop-shadow-[0_8px_26px_rgba(214,182,93,0.32)]'
                      }`}
                    >
                      {isPurple ? 'PKL' : 'IPL'}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="relative z-10 p-5 sm:p-6 pt-2 flex-1 flex flex-col justify-between">
                  <div>
                    <div
                      className={`text-[10.5px] font-bold uppercase tracking-[0.2em] mb-1.5 ${
                        isGoldFeatured
                          ? 'text-[#D6B65D]'
                          : isPurple
                            ? 'text-purple-300'
                            : 'text-amber-300/85'
                      }`}
                    >
                      {card.categoryLabel}
                    </div>

                    <h3 className="font-display text-2xl sm:text-[28px] font-black text-[#F4F0E6] tracking-tight leading-tight">
                      {card.title}
                    </h3>

                    <p className="text-xs sm:text-[13px] text-[#A6A29A] mt-2.5 leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  {/* Verified Config Metrics + Explore CTA */}
                  <div className="mt-5">
                    <div className="grid grid-cols-3 gap-2 mb-4 pt-3.5 border-t border-white/10">
                      {card.metrics.map((m) => (
                        <div
                          key={m.label}
                          className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-2 py-2 text-center"
                        >
                          <div
                            className={`font-display text-sm sm:text-base font-black ${
                              isGoldFeatured
                                ? 'text-[#F3D88B]'
                                : isPurple
                                  ? 'text-purple-300'
                                  : 'text-amber-300'
                            }`}
                          >
                            {m.value}
                          </div>
                          <div className="text-[9.5px] uppercase tracking-wider text-[#8E8A81] mt-0.5">
                            {m.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={!card.isAvailable}
                      onClick={() => handleCardActivate(card)}
                      className={`w-full h-11 min-h-[44px] rounded-full font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${ctaStyle}`}
                    >
                      <span>{card.isAvailable ? 'Explore Auction' : 'Coming Soon'}</span>
                      {card.isAvailable && (
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Accessible Card Selector Dots & Keyboard Jump Bar */}
        <div className="flex items-center justify-center gap-2 mt-4 px-4">
          {cards.map((card, index) => {
            const isActive = activeIndex === index;
            return (
              <button
                key={card.format}
                type="button"
                onClick={() => scrollToCard(index, 'smooth')}
                aria-label={`Show ${card.title}`}
                aria-current={isActive ? 'true' : undefined}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  isActive
                    ? 'w-8 bg-[#D6B65D]'
                    : 'w-2.5 bg-white/20 hover:bg-white/40'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};
