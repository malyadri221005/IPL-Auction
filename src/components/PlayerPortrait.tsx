'use client';

import React from 'react';
import { Player } from '@/shared/types';

export interface PlayerPortraitProps {
  player: Player | null | undefined;
  className?: string;
  aspectRatio?: '4/5' | 'square' | 'avatar';
  showBadge?: boolean;
  priority?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'responsive';
  variant?: 'card' | 'compact';
}

const TEAM_COLORS: Record<string, string> = {
  Chennai: '#F9CD05',
  CSK: '#F9CD05',
  Mumbai: '#004BA0',
  MI: '#004BA0',
  Bengaluru: '#E31B23',
  RCB: '#E31B23',
  Kolkata: '#8C43E6',
  KKR: '#8C43E6',
  Rajasthan: '#EA1A85',
  RR: '#EA1A85',
  Hyderabad: '#F26522',
  SRH: '#F26522',
  Delhi: '#3B82F6',
  DC: '#3B82F6',
  Punjab: '#DD1F2D',
  PBKS: '#DD1F2D',
  Gujarat: '#D6B65D',
  GT: '#D6B65D',
  Lucknow: '#0057E7',
  LSG: '#0057E7',
  PAT: '#15803D',
  PUN: '#F97316',
  JPP: '#EC4899',
  BB: '#D1121F',
  DEL: '#3B82F6',
  MUM: '#FF6600',
  BW: '#00A3E0',
  GG: '#EA580C',
  HAR: '#2563EB',
  TAM: '#EAB308',
  TEL: '#F59E0B',
  UP: '#B91C1C',
};

function getRoleAccentColor(role?: string): string {
  const r = (role || '').toUpperCase();
  if (r.startsWith('BAT')) return '#F5B83D';
  if (r.startsWith('BOWL')) return '#4C8DFF';
  if (r.startsWith('ALL') || r === 'AR') return '#2FCB8F';
  if (r.startsWith('WICKET') || r === 'WK') return '#A56BFF';
  if (r.startsWith('RAID')) return '#F97316';
  if (r.startsWith('DEF')) return '#3B82F6';
  return '#D6B65D';
}

function getInitials(player: Player): string {
  if (player.initials && player.initials.trim().length > 0) {
    return player.initials.trim().toUpperCase();
  }
  const parts = (player.name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const PlayerPortrait: React.FC<PlayerPortraitProps> = ({
  player,
  className = '',
  aspectRatio = '4/5',
  size = 'responsive',
  variant,
}) => {
  const aspectClass =
    aspectRatio === 'square'
      ? 'aspect-square'
      : aspectRatio === 'avatar'
      ? 'aspect-square rounded-full'
      : 'aspect-[4/5]';

  const sizeClass = (() => {
    switch (size) {
      case 'xs':
        return 'w-12 sm:w-14';
      case 'sm':
        return 'w-16 sm:w-20';
      case 'md':
        return 'w-24 sm:w-32';
      case 'lg':
        return 'w-40 sm:w-48';
      case 'xl':
        return 'w-52 sm:w-60 md:w-64';
      case 'responsive':
      default:
        return 'w-full';
    }
  })();

  if (!player) {
    return (
      <div
        className={`${aspectClass} ${sizeClass} rounded-2xl bg-[#0D0E12] border border-[#D6B65D]/30 flex items-center justify-center ${className}`}
      >
        <div className="w-7 h-7 rounded-full border-2 border-[#D6B65D]/40 border-t-[#D6B65D] animate-spin" />
      </div>
    );
  }

  const isPkl = Boolean(
    player.id?.startsWith('k-') ||
      player.id?.startsWith('pkl-') ||
      player.role === 'Raider' ||
      player.role === 'Defender' ||
      player.role === 'RAID' ||
      player.role === 'DEF'
  );

  const roleColor = getRoleAccentColor(player.role);
  const teamAccent = (player.team_code && TEAM_COLORS[player.team_code]) || (isPkl ? '#A855F7' : '#D6B65D');
  const initials = getInitials(player);
  const nationality = player.country || player.nationality || 'India';
  const isCompact = variant === 'compact' || size === 'xs' || size === 'sm';

  if (isCompact) {
    return (
      <div
        className={`relative overflow-hidden rounded-xl border select-none flex items-center justify-center ${aspectClass} ${sizeClass} ${className}`}
        style={{
          background: isPkl
            ? 'linear-gradient(145deg, #16111F 0%, #0D0E12 58%, #07080B 100%)'
            : 'linear-gradient(145deg, #1B160B 0%, #0E0F13 58%, #07080B 100%)',
          borderColor: `${teamAccent}55`,
          boxShadow: `inset 0 1px 0 rgba(214,182,93,0.16), 0 6px 18px rgba(0,0,0,0.45)`,
        }}
        aria-label={`${player.name} (${player.role})`}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-25"
          style={{
            background: `radial-gradient(circle at 50% 25%, ${teamAccent} 0%, transparent 70%)`,
          }}
        />
        <span className="relative z-10 font-display font-black text-sm sm:text-base tracking-wider text-[#F4F0E6] drop-shadow">
          {initials}
        </span>
        <div
          className="absolute bottom-0 inset-x-0 h-[3px]"
          style={{ backgroundColor: roleColor }}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border shadow-2xl group select-none ${aspectClass} ${sizeClass} ${className}`}
      style={{
        background: isPkl
          ? 'linear-gradient(160deg, #16111F 0%, #0E0F14 48%, #08090C 100%)'
          : 'linear-gradient(160deg, #1B160B 0%, #0E0F13 48%, #08090C 100%)',
        borderColor: 'rgba(214, 182, 93, 0.42)',
        boxShadow: `0 10px 30px -6px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(245, 196, 67, 0.18)`,
      }}
      aria-label={`${player.name} — ${player.role}, ${nationality}`}
    >
      {/* Subtle Architectural Diagonal Sheen */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.06]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, #D6B65D 0px, #D6B65D 1px, transparent 1px, transparent 14px)',
        }}
      />

      {/* Team / Sport Accent Glow */}
      <div
        className="absolute inset-0 opacity-25 pointer-events-none transition-opacity duration-300 group-hover:opacity-35"
        style={{
          background: `radial-gradient(circle at 50% 22%, ${teamAccent} 0%, transparent 65%)`,
        }}
      />

      {/* Inner Gold Hairline Frame */}
      <div className="absolute inset-1.5 rounded-xl border border-[#D6B65D]/15 pointer-events-none" />

      {/* Card Layout */}
      <div className="relative z-10 w-full h-full flex flex-col items-center justify-between p-2.5 sm:p-3.5">
        {/* Top Bar: Role & Sport/Team Tag */}
        <div className="w-full flex items-center justify-between gap-1 min-w-0">
          <span
            className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-black uppercase tracking-wide text-white shadow-sm truncate max-w-[68%]"
            style={{ backgroundColor: roleColor }}
          >
            <span className="truncate">{player.role}</span>
          </span>
          <span
            className={`text-[8px] sm:text-[9px] font-black tracking-widest uppercase shrink-0 ${
              isPkl ? 'text-purple-300' : 'text-[#D6B65D]'
            }`}
          >
            {player.team_code ? player.team_code.slice(0, 4) : isPkl ? 'PKL' : 'IPL'}
          </span>
        </div>

        {/* Centerpiece: Monogram Crest & Nationality */}
        <div className="flex flex-col items-center justify-center my-auto text-center w-full min-w-0 px-1">
          <div
            className="w-12 h-12 sm:w-16 sm:h-16 md:w-[72px] md:h-[72px] rounded-2xl flex items-center justify-center border-2 shadow-xl relative mb-2"
            style={{
              borderColor: '#D6B65D',
              background: `radial-gradient(circle at 35% 25%, ${teamAccent}30 0%, #0B0C10 80%)`,
              boxShadow: `0 6px 20px rgba(0,0,0,0.65), 0 0 18px ${teamAccent}25`,
            }}
          >
            <span className="font-display font-black text-xl sm:text-2xl md:text-3xl text-[#F4F0E6] tracking-wider leading-none">
              {initials}
            </span>
          </div>

          <span className="px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold uppercase tracking-wider bg-[#121318] border border-[#D6B65D]/40 text-[#E8C66A] max-w-full truncate">
            {nationality}
          </span>

          <p className="font-display font-bold text-[11px] sm:text-sm text-[#F4F0E6] tracking-wide mt-1.5 line-clamp-1 max-w-full">
            {player.name}
          </p>
        </div>

        {/* Bottom Metadata Strip */}
        <div className="w-full pt-1.5 border-t border-[#D6B65D]/20 flex items-center justify-between gap-1 text-[8px] font-bold uppercase tracking-wider text-floodlight-muted">
          <span className="truncate">
            {player.jersey_number ? `PLAYER #${player.jersey_number}` : isPkl ? 'PKL POOL' : 'IPL POOL'}
          </span>
          <span className="text-[#D6B65D] font-mono shrink-0">
            {player.capped ? 'Capped' : 'Uncapped'}
          </span>
        </div>
      </div>

      {/* Persistent Bottom Role Accent Bar */}
      <div
        className="absolute bottom-0 inset-x-0 h-1 z-20 pointer-events-none"
        style={{ backgroundColor: roleColor }}
      />
    </div>
  );
};
