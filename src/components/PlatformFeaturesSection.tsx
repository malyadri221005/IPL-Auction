'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Radio, Wallet, Users, Trophy, BarChart3 } from 'lucide-react';

interface FeatureItem {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  accent: 'gold' | 'neutral' | 'purple';
}

const FEATURES: FeatureItem[] = [
  {
    id: 'realtime-bidding',
    icon: Radio,
    title: 'Real-time multiplayer bidding',
    description:
      'Synchronized room timers, live bid increments, and instant hammer outcomes across every connected manager.',
    accent: 'gold',
  },
  {
    id: 'smart-purse',
    icon: Wallet,
    title: 'Smart purse management',
    description:
      'Track remaining budget and minimum reserve per open slot automatically so every bid stays rule-compliant.',
    accent: 'neutral',
  },
  {
    id: 'squad-composition',
    icon: Users,
    title: 'Squad composition',
    description:
      'Monitor role balance, overseas caps, and franchise roster requirements as your squad fills out.',
    accent: 'neutral',
  },
  {
    id: 'ipl-pkl-support',
    icon: Trophy,
    title: 'IPL and PKL support',
    description:
      'Switch seamlessly between IPL 2027 Mini, IPL Mega, and Pro Kabaddi League with authentic sport-specific pools.',
    accent: 'purple',
  },
  {
    id: 'live-scoreboard',
    icon: BarChart3,
    title: 'Live auction scoreboard',
    description:
      'Follow real-time team rosters, highest bids, and post-auction squad evaluations on a broadcast-grade board.',
    accent: 'neutral',
  },
];

export const PlatformFeaturesSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="features"
      aria-label="Why Sports Auction"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-white/[0.06]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#D6B65D]">
            Engineered For Auction Night
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-black text-[#F4F0E6] uppercase tracking-tight mt-1.5">
            WHY SPORTS AUCTION?
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#A6A29A] max-w-md leading-relaxed">
          Built around live auction mechanics, verified player pools, and transparent squad rules.
        </p>
      </div>

      {/* 5-Pillar Grid: responsive 1 -> 2 -> 3/5 layout with zero hidden items on mobile */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {FEATURES.map((item, index) => {
          const Icon = item.icon;
          const iconBoxClass =
            item.accent === 'gold'
              ? 'bg-[#D6B65D]/15 border-[#D6B65D]/35 text-[#F3D88B]'
              : item.accent === 'purple'
                ? 'bg-purple-500/15 border-purple-400/35 text-purple-300'
                : 'bg-white/[0.04] border-white/15 text-[#F4F0E6]';

          return (
            <motion.div
              key={item.id}
              initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }
              }
              className="rounded-2xl border border-white/10 bg-[#101115] p-5 flex flex-col justify-between hover:border-white/20 transition-colors"
            >
              <div>
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${iconBoxClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-[#F4F0E6] leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs text-[#A6A29A] mt-2 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
};
