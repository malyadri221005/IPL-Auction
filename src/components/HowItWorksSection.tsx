'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface StepItem {
  number: string;
  title: string;
  description: string;
}

const STEPS: StepItem[] = [
  {
    number: '01',
    title: 'Create or join an auction',
    description:
      'Launch a private room for IPL 2027 Mini, IPL Mega, or PKL, or enter a 6-character code shared by your host.',
  },
  {
    number: '02',
    title: 'Bid against friends in real time',
    description:
      'Compete head-to-head on live player lots with synchronized countdowns, instant bid increments, and gavel calls.',
  },
  {
    number: '03',
    title: 'Build your ultimate squad',
    description:
      'Balance your remaining purse, satisfy franchise slot rules, and review your final squad evaluation.',
  },
];

export const HowItWorksSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="how-it-works"
      aria-label="How It Works"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-[#E8DCD5]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#D9571E]">
            How It Works
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-[#292526] mt-1.5">
            FROM LOBBY TO CHAMPION SQUAD
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#6B6260] max-w-md leading-relaxed">
          Three straightforward steps to host a competitive multiplayer auction night with friends.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {STEPS.map((step, index) => {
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
              className="relative rounded-2xl border border-[#E8DCD5] bg-white p-6 sm:p-7 flex flex-col justify-between transition-colors hover:border-[#F0782D] shadow-sm"
            >
              <div>
                <div className="mb-4">
                  <span className="font-mono text-xs font-extrabold tracking-[0.2em] text-[#D9571E] px-2.5 py-1 rounded-md bg-[#FFE6D2] border border-[#F0782D]/30">
                    STEP {step.number}
                  </span>
                </div>

                <h3 className="font-display text-2xl font-bold text-[#292526] leading-snug">
                  {step.title}
                </h3>

                <p className="text-xs sm:text-[13.5px] text-[#6B6260] mt-2.5 leading-relaxed">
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
