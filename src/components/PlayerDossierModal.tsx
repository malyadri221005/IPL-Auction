'use client';

import React, { useEffect, useState } from 'react';
import { Ipl2027PlayerStatsRecord, Player } from '@/shared/types';
import { formatCurrency } from '@/shared/constants';
import { X, Activity } from 'lucide-react';
import { PlayerPortrait } from './PlayerPortrait';
import { PlayerStatsCarousel } from './PlayerStatsCarousel';
import { Dossier2026Sections } from './Ipl2027StatsSections';
import { getIplCareerStats } from '@/shared/player-career-data';
import { getIpl2027PlayerRecord } from '@/shared/ipl-2027-stats';

interface PlayerDossierModalProps {
  player: Player;
  onClose: () => void;
}

export const PlayerDossierModal: React.FC<PlayerDossierModalProps> = ({ player, onClose }) => {
  const careerStats = getIplCareerStats(player) || player.ipl_career_stats;

  const isPkl =
    player.id?.startsWith('k-') ||
    player.id?.startsWith('pkl-') ||
    ['Raider', 'Defender', 'All-Rounder', 'RAID', 'DEF'].includes(player.role);

  const static2027Record = !isPkl ? getIpl2027PlayerRecord(player) : undefined;
  const [dynamic2027Record, setDynamic2027Record] = useState<Ipl2027PlayerStatsRecord | undefined>(
    static2027Record
  );

  useEffect(() => {
    setDynamic2027Record(static2027Record);
    if (isPkl || !static2027Record) return;
    let active = true;
    fetch(`/api/players/${encodeURIComponent(player.id)}/stats`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !data.auction_id) return;
        setDynamic2027Record((prev) => ({
          ...(prev || static2027Record),
          mini_id: data.player_id || static2027Record.mini_id,
          auction_id: data.auction_id,
          name: data.canonical_name || static2027Record.name,
          country: data.nationality || static2027Record.country,
          role: data.role || static2027Record.role,
          state_association: data.state_association ?? static2027Record.state_association,
          data_status: data.status || static2027Record.data_status,
          verification_confidence:
            data.verification_confidence ?? static2027Record.verification_confidence,
          is_strict_verified:
            data.is_strict_verified ?? static2027Record.is_strict_verified,
          strict_verified_competitions:
            data.strict_verified_competitions ?? static2027Record.strict_verified_competitions,
          high_confidence_competitions:
            data.high_confidence_competitions ?? static2027Record.high_confidence_competitions,
          partial_reasons: data.partial_reasons ?? static2027Record.partial_reasons,
          overall_2026: data.overall_2026 ?? static2027Record.overall_2026,
          last_tournament: data.last_tournament ?? static2027Record.last_tournament,
          by_competition: data.by_competition ?? static2027Record.by_competition,
          competitions: data.competitions ?? static2027Record.competitions,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [player.id, isPkl, static2027Record]);

  const ipl2027Record = dynamic2027Record;

  const roleColor = (() => {
    const r = (player.role || '').toUpperCase();
    if (r.startsWith('RAID')) return '#EA580C';
    if (r.startsWith('DEF')) return '#2563EB';
    if (r.startsWith('BAT')) return '#F5B83D';
    if (r.startsWith('BOWL')) return '#4C8DFF';
    if (r.startsWith('ALL') || r === 'AR') return '#2FCB8F';
    if (r.startsWith('WICKET') || r === 'WK') return '#A56BFF';
    return '#FF7A1A';
  })();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-[#302C30] border border-night-border rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header Strip with Team Accent */}
        <div
          className="p-4 sm:p-5 flex items-center justify-between border-b border-night-border relative"
          style={{ background: `linear-gradient(135deg, ${roleColor}22 0%, #101114 100%)` }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-16 sm:w-20 flex-shrink-0">
              <PlayerPortrait player={player} aspectRatio="4/5" variant="compact" />
            </div>
            <div className="truncate">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-black uppercase text-white"
                  style={{ backgroundColor: roleColor }}
                >
                  {player.role}
                </span>
                <span className="text-[11px] font-bold text-flare uppercase tracking-wider">
                  {player.category || (isPkl ? 'PKL Talent' : 'IPL Talent')}
                </span>
                {ipl2027Record?.auction_id && (
                  <span className="px-1.5 py-0.5 rounded bg-night-raised border border-turf/40 text-[10px] font-mono font-bold text-turf">
                    {ipl2027Record.auction_id}
                  </span>
                )}
                {player.jersey_number && (
                  <span className="px-1.5 py-0.5 rounded bg-night-raised border border-night-border text-[10px] font-bold text-floodlight-muted">
                    PLAYER #{player.jersey_number}
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-black text-floodlight truncate mt-1">
                {player.name}
              </h2>
              {player.team && (
                <div className="text-[11px] text-floodlight-muted truncate mt-0.5">
                  {player.team}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Player Profile"
            className="p-1.5 rounded-full bg-night-raised hover:bg-night-border text-floodlight-muted hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs text-floodlight-muted">
          {/* Quick Specifications */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="p-2.5 rounded-xl bg-night-raised border border-night-border">
              <div className="text-[10px] text-floodlight-muted font-bold uppercase">Nationality</div>
              <div className="font-bold text-sm text-floodlight mt-0.5">{player.country || player.nationality}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-night-raised border border-night-border">
              <div className="text-[10px] text-floodlight-muted font-bold uppercase">Base Price</div>
              <div className="font-display font-black text-sm text-flare mt-0.5">{formatCurrency(player.base_price)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-night-raised border border-night-border">
              <div className="text-[10px] text-floodlight-muted font-bold uppercase">
                {isPkl ? 'Tier / Category' : 'Status'}
              </div>
              <div className="font-bold text-sm text-turf mt-0.5">
                {isPkl
                  ? player.category || (player.tier ? `Category ${player.tier}` : 'Category C')
                  : player.capped
                  ? 'Capped International'
                  : 'Uncapped'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-night-raised border border-night-border">
              <div className="text-[10px] text-floodlight-muted font-bold uppercase">
                {isPkl ? 'Tactical Position' : 'Batting Style'}
              </div>
              <div className="font-bold text-sm text-floodlight mt-0.5 truncate">
                {isPkl
                  ? player.position_detail || player.role || 'Raider'
                  : player.batting_style || 'Right Handed'}
              </div>
            </div>
          </div>

          {/* Tactical Roles / Batting & Bowling Styles */}
          {isPkl ? (
            <div className="rounded-xl bg-night p-3.5 border border-night-border flex flex-col sm:flex-row justify-between gap-3">
              <div>
                <span className="text-[10px] text-floodlight-muted uppercase font-bold block">Primary Role</span>
                <span className="font-bold text-sm text-floodlight">{player.role}</span>
              </div>
              <div>
                <span className="text-[10px] text-floodlight-muted uppercase font-bold block">Tactical Sub-Position</span>
                <span className="font-bold text-sm text-floodlight">{player.position_detail || player.role}</span>
              </div>
              <div>
                <span className="text-[10px] text-floodlight-muted uppercase font-bold block">Registered PKL Franchise</span>
                <span className="font-bold text-sm text-flare">{player.team || 'Central PKL Pool'}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-night p-3.5 border border-night-border flex flex-col sm:flex-row justify-between gap-3">
              <div>
                <span className="text-[10px] text-floodlight-muted uppercase font-bold block">Batting Style</span>
                <span className="font-bold text-sm text-floodlight">{player.batting_style || 'Right Handed Bat'}</span>
              </div>
              <div>
                <span className="text-[10px] text-floodlight-muted uppercase font-bold block">Bowling Specialization</span>
                <span className="font-bold text-sm text-floodlight">{player.bowling_style || 'None / Part-Time'}</span>
              </div>
              <div>
                <span className="text-[10px] text-floodlight-muted uppercase font-bold block">Registered IPL Franchise</span>
                <span className="font-bold text-sm text-flare">{player.team || 'Auction Central Pool'}</span>
              </div>
            </div>
          )}

          {/* IPL 2027 Dataset: Overall 2026, Last Tournament & Tournament Performance */}
          {ipl2027Record && <Dossier2026Sections record={ipl2027Record} />}

          {/* Dual Historical / Carousel Statistics */}
          {(!ipl2027Record || careerStats?.has_ipl_career) && (
            <PlayerStatsCarousel player={player} autoRotateInterval={5000} />
          )}

          {/* Strategic Scouting Assessment */}
          <div className="rounded-xl bg-night-raised p-4 border border-night-border space-y-2">
            <span className="font-bold text-xs uppercase tracking-wider text-floodlight flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-turf" />
              Scouting Assessment & Squad Fit
            </span>
            <p className="leading-relaxed text-floodlight-muted">
              {isPkl ? (
                <>
                  {player.name} provides high strategic utility as an auction asset. With established Pro Kabaddi League
                  mat experience, this player bolsters squad depth and tactical flexibility. In competitive PKL auction environments,
                  securing this profile provides immediate balance to the Starting 7 roster.
                </>
              ) : (
                <>
                  {player.name} provides high strategic utility as an auction asset. With established domestic and international
                  match experience, this player bolsters squad depth and tactical flexibility. In competitive auction environments,
                  securing this profile provides immediate balance to the team roster.
                </>
              )}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-night border-t border-night-border flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-flare hover:bg-flare-hover text-night-bg font-black text-xs shadow-md transition-colors"
          >
            Close Profile
          </button>
        </div>
      </div>
    </div>
  );
};
