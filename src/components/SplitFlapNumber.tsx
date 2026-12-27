'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency } from '@/shared/constants';
import { FranchiseLogo } from '@/components/FranchiseLogo';

interface SplitFlapNumberProps {
  amount: number;
  isLeading: boolean;
  leaderTeamName?: string;
  leaderShortCode?: string;
  leaderColor?: string;
  isPkl?: boolean;
  isMiniAuction?: boolean;
}

export const SplitFlapNumber: React.FC<SplitFlapNumberProps> = ({
  amount,
  isLeading,
  leaderTeamName,
  leaderShortCode,
  leaderColor = '#D6B65D',
  isPkl = false,
  isMiniAuction = false,
}) => {
  const [prevAmount, setPrevAmount] = useState(amount);
  const [pulse, setPulse] = useState(false);

  const formatted = amount > 0 ? formatCurrency(amount) : 'NO BIDS';

  useEffect(() => {
    if (amount !== prevAmount) {
      setPulse(true);
      const timer = setTimeout(() => setPulse(false), 650);
      setPrevAmount(amount);
      return () => clearTimeout(timer);
    }
  }, [amount, prevAmount]);

  return (
    <div
      className={`scoreboard-panel rounded-card p-4 sm:p-5 text-center transition-all duration-200 relative overflow-hidden ${
        pulse
          ? 'ring-2 ring-flare border-flare/60'
          : isLeading
            ? 'border-turf/60'
            : ''
      }`}
    >
      <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-floodlight-muted mb-1 flex items-center justify-center gap-2">
        <span>CURRENT HIGHEST BID</span>
        {amount > 0 && (
          <span
            className={`w-2 h-2 rounded-full inline-block ${
              isPkl ? 'bg-purple-400 animate-ping' : 'bg-turf'
            }`}
          />
        )}
      </div>

      {/* Numerical Display */}
      <div className="flex items-center justify-center h-16 sm:h-20 overflow-hidden my-1">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={formatted}
            initial={{ y: -22, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 22, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="font-display text-4xl sm:text-6xl font-black tracking-tight text-floodlight tabular-nums leading-none select-none"
          >
            {formatted}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Leader Status Pill */}
      <div className="mt-2 flex items-center justify-center">
        {amount === 0 ? (
          <span className="inline-flex items-center px-3 py-1 rounded-pill text-xs font-medium bg-night-border/70 text-floodlight-muted border border-night-border">
            Awaiting opening bid
          </span>
        ) : isLeading ? (
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-pill text-xs sm:text-sm font-bold bg-turf/15 text-turf border border-turf/60">
            {isMiniAuction && leaderShortCode ? (
              <FranchiseLogo shortCode={leaderShortCode} size={18} color={leaderColor} />
            ) : (
              <span className="w-2 h-2 rounded-full bg-turf" />
            )}
            <span>YOU ARE LEADING{leaderShortCode ? ` (${leaderShortCode})` : ''}</span>
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-2 px-3.5 py-1 rounded-pill text-xs sm:text-sm font-semibold text-floodlight border"
            style={{
              backgroundColor: `${leaderColor}1A`,
              borderColor: `${leaderColor}80`,
            }}
          >
            {isMiniAuction && leaderShortCode ? (
              <FranchiseLogo shortCode={leaderShortCode} size={18} color={leaderColor} />
            ) : (
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: leaderColor }}
              />
            )}
            <span>{leaderShortCode || leaderTeamName} leading</span>
          </span>
        )}
      </div>
    </div>
  );
};
