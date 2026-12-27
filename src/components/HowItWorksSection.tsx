'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { DoorOpen, Gavel, ShieldCheck } from 'lucide-react';

interface StepItem {
  number: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STEPS: StepItem[] = [
  {
    number: '01',
    title: 'Create or join an auction',
    description:
      'Launch a private room for IPL 2027 Mini, IPL Mega, or PKL, or enter a 6-character code shared by your host.',
    icon: DoorOpen,
  },
  {
    number: '02',
    title: 'Bid against friends in real time',
    description:
      'Compete head-to-head on live player lots with synchronized countdowns, instant bid increments, and gavel calls.',
    icon: Gavel,
  },
  {
    number: '03',
    title: 'Build your ultimate squad',
    description:
      'Balance your remaining purse, satisfy franchise slot rules, and review your final squad evaluation.',
    icon: ShieldCheck,
  },
];

export const HowItWorksSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="how-it-works"
      aria-label="How It Works"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-white/[0.06]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#D6B65D]">
            How It Works
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-[#F4F0E6] mt-1.5">
            FROM LOBBY TO CHAMPION SQUAD
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#A6A29A] max-w-md leading-relaxed">
          Three straightforward steps to host a competitive multiplayer auction night with friends.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <motion.article
              key={step.number}
              initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.5, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }
              }
              className="relative rounded-2xl border border-white/10 bg-[#101115] p-6 sm:p-7 flex flex-col justify-between transition-colors hover:border-white/20"
            >
              <div>
                <div className="flex items-center justify-between gap-4 mb-5">
                  <span className="font-mono text-xs font-extrabold tracking-[0.2em] text-[#D6B65D] px-2.5 py-1 rounded-md bg-[#D6B65D]/10 border border-[#D6B65D]/25">
                    STEP {step.number}
                  </span>
                  <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#F4F0E6]">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>

                <h3 className="font-display text-2xl font-bold text-[#F4F0E6] leading-snug">
                  {step.title}
                </h3>

                <p className="text-xs sm:text-[13.5px] text-[#A6A29A] mt-2.5 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
};
