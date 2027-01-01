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
      className="relative w-full py-12 sm:py-16 lg:py-20 overflow-hidden bg-gradient-to-b from-[#302C30] via-[#4B2529]/75 to-[#302C30]"
    >
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header + Desktop Arrow Controls */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F0782D]/50 bg-[#702326]/70 px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-[#FF852E] mb-2.5">
              <span>Live Auction Formats</span>
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white">
              EXPLORE AUCTION <span className="text-[#FF852E]">EXPERIENCES</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#D2C9C8] mt-2 max-w-xl leading-relaxed">
              Swipe, drag, or browse each live format. Select the{' '}
              <span className="text-[#FF852E] font-semibold">IPL 2027 Mini Auction</span> or
              launch IPL Mega and PKL rooms directly.
            </p>
          </div>

          {/* Arrow Navigation Controls */}
          <div className="flex items-center gap-2.5 self-start sm:self-end shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous auction experience"
              className="w-10 h-10 rounded-full border border-[#E8DCD5] bg-white hover:border-[#F0782D] hover:bg-[#FFF1E6] text-[#292526] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next auction experience"
              className="w-10 h-10 rounded-full border border-[#E8DCD5] bg-white hover:border-[#F0782D] hover:bg-[#FFF1E6] text-[#292526] flex items-center justify-center transition-colors cursor-pointer"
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
              ? 'border-[#F0782D] hover:border-[#D9571E] shadow-[0_10px_28px_rgba(41,37,38,0.08)]'
              : 'border-[#E8DCD5] hover:border-[#F0782D] shadow-[0_10px_28px_rgba(41,37,38,0.06)]';

            const badgeStyle = isGoldFeatured
              ? 'border-[#F0782D]/40 bg-[#F0782D] text-white'
              : 'border-[#F0782D]/35 bg-white text-[#D9571E]';

            const ctaStyle = 'bg-[#F0782D] hover:bg-[#FF852E] text-white';

            return (
              <div
                key={card.format}
                ref={(el) => {
                  cardRefs.current[index] = el;
                }}
                className={`snap-center shrink-0 w-[85vw] max-w-[360px] sm:w-[410px] sm:max-w-none lg:w-[460px] xl:w-[490px] group relative rounded-2xl border ${borderStyle} bg-white overflow-hidden transition-all duration-300 flex flex-col justify-between`}
              >
                {/* Clean Light SRH Card Header */}
                <div className="bg-[#FFE6D2]/70 border-b border-[#E8DCD5] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${badgeStyle}`}
                  >
                    <span>{card.configTag}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                      card.isAvailable
                        ? 'border-emerald-600/25 bg-emerald-50 text-emerald-700'
                        : 'border-[#E8DCD5] bg-[#FFF8F2] text-[#6B6260]'
                    }`}
                  >
                    {card.isAvailable && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />}
                    <span>{card.statusLabel}</span>
                  </span>
                </div>

                {/* Card Body */}
                <div className="relative z-10 p-5 sm:p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.2em] mb-1.5 text-[#D9571E]">
                      {card.categoryLabel}
                    </div>

                    <h3 className="font-display text-2xl sm:text-[28px] font-black text-[#292526] tracking-tight leading-tight">
                      {card.title}
                    </h3>

                    <p className="text-xs sm:text-[13px] text-[#6B6260] mt-2.5 leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  {/* Verified Config Metrics + Explore CTA */}
                  <div className="mt-5">
                    <div className="grid grid-cols-3 gap-2 mb-4 pt-3.5 border-t border-[#E8DCD5]">
                      {card.metrics.map((m) => (
                        <div
                          key={m.label}
                          className="rounded-xl bg-[#FFF8F2] border border-[#E8DCD5] px-2 py-2 text-center"
                        >
                          <div className="font-display text-sm sm:text-base font-black text-[#D9571E]">
                            {m.value}
                          </div>
                          <div className="text-[9.5px] uppercase tracking-wider text-[#6B6260] mt-0.5">
                            {m.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={!card.isAvailable}
                      onClick={() => handleCardActivate(card)}
                      className={`w-full h-11 min-h-[44px] rounded-full font-extrabold text-xs sm:text-sm flex items-center justify-center transition-all duration-200 active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${ctaStyle}`}
                    >
                      {card.isAvailable ? 'Explore Auction' : 'Coming Soon'}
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
                    ? 'w-8 bg-[#F0782D]'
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
