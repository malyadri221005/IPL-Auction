'use client';

import React, { useState } from 'react';
import {
  Ipl2027BattingStats,
  Ipl2027BowlingStats,
  Ipl2027CompetitionStats,
  Ipl2027FieldingStats,
  Ipl2027PlayerStatsRecord,
} from '@/shared/types';
import { formatCricketDate } from '@/shared/ipl-2027-stats';
import { Calendar, CheckCircle2, ChevronDown, ChevronUp, Shield, Trophy } from 'lucide-react';

export function fmtStatInt(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
  return val.toLocaleString('en-IN');
}

export function fmtStatDec(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
  return val.toFixed(digits);
}

export function fmtStatStr(val: string | null | undefined): string {
  if (val === null || val === undefined || val.trim() === '') return 'N/A';
  return val;
}

export const CompactStatTile: React.FC<{
  label: string;
  value: string | number;
  highlight?: 'flare' | 'turf' | 'sky';
  compact?: boolean;
  title?: string;
}> = ({ label, value, highlight, compact = false, title }) => {
  const isUnavailable = value === 'N/A' || value === '—';
  const colorClass = isUnavailable
    ? 'text-floodlight-subtle'
    : highlight === 'flare'
    ? 'text-flare'
    : highlight === 'turf'
    ? 'text-turf'
    : highlight === 'sky'
    ? 'text-sky-300'
    : 'text-floodlight';

  return (
    <div
      title={isUnavailable ? `${label}: Unavailable in captured source` : title}
      className={`bg-night-raised/75 rounded-lg ${compact ? 'p-1.5' : 'p-2'} border border-night-border/50 flex flex-col justify-center min-w-0 text-center`}
    >
      <div className="text-[8px] sm:text-[9px] text-floodlight-muted uppercase font-bold truncate tracking-wider">
        {label}
      </div>
      <div
        className={`font-display ${compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'} font-black tabular-nums truncate mt-0.5 ${colorClass}`}
      >
        {value}
      </div>
    </div>
  );
};

export const DataStatusBadge: React.FC<{
  status: Ipl2027PlayerStatsRecord['data_status'];
  verificationConfidence?: Ipl2027PlayerStatsRecord['verification_confidence'];
}> = ({ status, verificationConfidence }) => {
  if (verificationConfidence === 'HIGH_ONLY') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[9px] font-black uppercase tracking-wider">
        High Confidence (Not Strict Verified)
      </span>
    );
  }
  if (verificationConfidence === 'VERIFIED_AND_HIGH') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-turf/15 border border-amber-400/40 text-turf text-[9px] font-black uppercase tracking-wider">
        <CheckCircle2 className="w-2.5 h-2.5" />
        Verified + High Confidence
      </span>
    );
  }
  if (status === 'COMPLETE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-turf/15 border border-turf/35 text-turf text-[9px] font-black uppercase tracking-wider">
        <CheckCircle2 className="w-2.5 h-2.5" />
        Strict Verified · Complete
      </span>
    );
  }
  if (status === 'PARTIAL') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[9px] font-black uppercase tracking-wider">
        Strict Verified · Partial
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-night-raised border border-night-border text-floodlight-muted text-[9px] font-bold uppercase tracking-wider">
      No 2026 Data
    </span>
  );
};

export const BattingStatsBlock: React.FC<{
  batting: Ipl2027BattingStats;
  variant: 'overall' | 'tournament';
  compact?: boolean;
}> = ({ batting, variant, compact = false }) => {
  const fields: Array<{ label: string; value: string | number; highlight?: 'flare' | 'turf' }> =
    variant === 'overall'
      ? [
          { label: 'Matches', value: fmtStatInt(batting.matches) },
          { label: 'Innings', value: fmtStatInt(batting.innings) },
          { label: 'NO', value: fmtStatInt(batting.not_outs) },
          { label: 'Runs', value: fmtStatInt(batting.runs), highlight: 'flare' },
          { label: 'HS', value: fmtStatStr(batting.high_score) },
          { label: 'Avg', value: fmtStatDec(batting.average) },
          { label: 'SR', value: fmtStatDec(batting.strike_rate), highlight: 'turf' },
          { label: 'Balls', value: fmtStatInt(batting.balls) },
          { label: '100s', value: fmtStatInt(batting.hundreds) },
          { label: '50s', value: fmtStatInt(batting.fifties) },
          { label: '4s', value: fmtStatInt(batting.fours) },
          { label: '6s', value: fmtStatInt(batting.sixes) },
          { label: 'Ducks', value: fmtStatInt(batting.ducks) },
        ]
      : [
          { label: 'Matches', value: fmtStatInt(batting.matches) },
          { label: 'Innings', value: fmtStatInt(batting.innings) },
          { label: 'NO', value: fmtStatInt(batting.not_outs) },
          { label: 'Runs', value: fmtStatInt(batting.runs), highlight: 'flare' },
          { label: 'HS', value: fmtStatStr(batting.high_score) },
          { label: 'Avg', value: fmtStatDec(batting.average) },
          { label: 'SR', value: fmtStatDec(batting.strike_rate), highlight: 'turf' },
          { label: 'Balls', value: fmtStatInt(batting.balls) },
          { label: '100s', value: fmtStatInt(batting.hundreds) },
          { label: '50s', value: fmtStatInt(batting.fifties) },
          { label: '4s', value: fmtStatInt(batting.fours) },
          { label: '6s', value: fmtStatInt(batting.sixes) },
          { label: 'Ducks', value: fmtStatInt(batting.ducks) },
        ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[9px] font-black uppercase tracking-wider text-flare bg-flare/10 px-1.5 py-0.5 rounded border border-flare/25">
          Batting
        </span>
        {batting.innings !== null &&
          batting.innings > 0 &&
          (batting.average === null || batting.strike_rate === null) && (
            <span className="text-[9px] text-amber-300/85">
              Incomplete inputs — undefined rate shown as N/A
            </span>
          )}
      </div>
      <div
        className={`grid ${
          compact
            ? 'grid-cols-4 sm:grid-cols-6'
            : variant === 'overall'
            ? 'grid-cols-3 sm:grid-cols-6'
            : 'grid-cols-3 sm:grid-cols-5'
        } gap-1.5`}
      >
        {fields.map(f => (
          <CompactStatTile
            key={f.label}
            label={f.label}
            value={f.value}
            highlight={f.highlight}
            compact={compact}
          />
        ))}
      </div>
    </div>
  );
};

export const BowlingStatsBlock: React.FC<{
  bowling: Ipl2027BowlingStats;
  variant: 'overall' | 'tournament';
  compact?: boolean;
}> = ({ bowling, variant, compact = false }) => {
  const fields: Array<{ label: string; value: string | number; highlight?: 'flare' | 'turf' | 'sky' }> =
    variant === 'overall'
      ? [
          { label: 'Matches', value: fmtStatInt(bowling.matches) },
          { label: 'Innings', value: fmtStatInt(bowling.innings) },
          { label: 'Overs', value: fmtStatStr(bowling.overs) },
          { label: 'Balls', value: fmtStatInt(bowling.balls) },
          { label: 'Maidens', value: fmtStatInt(bowling.maidens) },
          { label: 'Runs', value: fmtStatInt(bowling.runs_conceded) },
          { label: 'Wickets', value: fmtStatInt(bowling.wickets), highlight: 'flare' },
          { label: 'Avg', value: fmtStatDec(bowling.average) },
          { label: 'Econ', value: fmtStatDec(bowling.economy), highlight: 'turf' },
          { label: 'SR', value: fmtStatDec(bowling.strike_rate) },
          { label: 'Best', value: fmtStatStr(bowling.best), highlight: 'sky' },
          { label: '4W', value: fmtStatInt(bowling.four_w) },
          { label: '5W', value: fmtStatInt(bowling.five_w) },
        ]
      : [
          { label: 'Matches', value: fmtStatInt(bowling.matches) },
          { label: 'Innings', value: fmtStatInt(bowling.innings) },
          { label: 'Overs', value: fmtStatStr(bowling.overs) },
          { label: 'Runs', value: fmtStatInt(bowling.runs_conceded) },
          { label: 'Wickets', value: fmtStatInt(bowling.wickets), highlight: 'flare' },
          { label: 'Econ', value: fmtStatDec(bowling.economy), highlight: 'turf' },
          { label: 'Avg', value: fmtStatDec(bowling.average) },
          { label: 'SR', value: fmtStatDec(bowling.strike_rate) },
          { label: 'Best', value: fmtStatStr(bowling.best), highlight: 'sky' },
        ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[9px] font-black uppercase tracking-wider text-sky-300 bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-400/25">
          Bowling
        </span>
        {bowling.overs_basis && (
          <span className="text-[9px] text-floodlight-subtle font-medium">
            Unit:{' '}
            {bowling.overs_basis === 'hundred_5_ball_sets'
              ? '100-ball (5 balls/set)'
              : '6 balls/over'}
          </span>
        )}
      </div>
      <div
        className={`grid ${
          compact
            ? 'grid-cols-4 sm:grid-cols-5'
            : variant === 'overall'
            ? 'grid-cols-3 sm:grid-cols-5'
            : 'grid-cols-3 sm:grid-cols-5'
        } gap-1.5`}
      >
        {fields.map(f => (
          <CompactStatTile
            key={f.label}
            label={f.label}
            value={f.value}
            highlight={f.highlight}
            compact={compact}
          />
        ))}
      </div>
    </div>
  );
};

export const FieldingStatsBlock: React.FC<{
  fielding: Ipl2027FieldingStats | null;
  compact?: boolean;
}> = ({ fielding, compact = false }) => {
  if (!fielding) {
    return (
      <div className="rounded-lg bg-night-raised/50 border border-night-border/40 px-3 py-2 flex items-center justify-between gap-2">
        <span className="text-[9px] font-black uppercase tracking-wider text-turf bg-turf/10 px-1.5 py-0.5 rounded border border-turf/25">
          Fielding
        </span>
        <span className="text-[10px] text-floodlight-subtle">
          Unavailable in captured state-league sources
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[9px] font-black uppercase tracking-wider text-turf bg-turf/10 px-1.5 py-0.5 rounded border border-turf/25">
          Fielding
        </span>
        {fielding.note && (
          <span className="text-[9px] text-floodlight-subtle">{fielding.note}</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <CompactStatTile label="Catches" value={fmtStatInt(fielding.catches)} highlight="turf" compact={compact} />
        <CompactStatTile label="Stumpings" value={fmtStatInt(fielding.stumpings)} compact={compact} />
        <CompactStatTile label="Run-Outs" value={fmtStatInt(fielding.run_outs)} compact={compact} />
      </div>
    </div>
  );
};

export const Dossier2026Sections: React.FC<{ record: Ipl2027PlayerStatsRecord }> = ({ record }) => {
  const [showCompetitions, setShowCompetitions] = useState(false);
  const overall = record.overall_2026;
  const lt = record.last_tournament;

  return (
    <div className="space-y-4">
      {/* SECTION A – OVERALL 2026 STATS */}
      <section
        aria-label="Overall 2026 Statistics"
        className="rounded-xl bg-night-surface/90 border border-night-border p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-night-border/60">
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-flare flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>SECTION A – OVERALL 2026 STATS</span>
              <span className="px-1.5 py-0.5 rounded bg-night-raised border border-night-border text-[9px] font-mono text-floodlight-muted">
                {record.auction_id}
              </span>
            </h3>
            <p className="text-[10px] text-floodlight-muted mt-0.5">
              {record.source_count > 0
                ? `${record.verification_confidence === 'HIGH_ONLY' ? 'High-confidence' : 'Verified / captured'} 2026 performance across ${record.source_count} competition${record.source_count === 1 ? '' : 's'}`
                : 'No verified or high-confidence 2026 competition records in supplied dataset'}
            </p>
          </div>
          <DataStatusBadge
            status={record.data_status}
            verificationConfidence={record.verification_confidence}
          />
        </div>

        {record.competitions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {record.competitions.map(comp => (
              <span
                key={comp}
                className="px-2 py-0.5 rounded-md bg-night-raised border border-night-border text-[10px] font-semibold text-floodlight-muted"
              >
                {comp}
              </span>
            ))}
          </div>
        )}

        {!overall ? (
          <div className="rounded-lg bg-night-raised/60 border border-night-border/50 p-3.5 text-center">
            <div className="text-xs font-bold text-flare">Overall 2026 Statistics Unavailable</div>
            <p className="text-[11px] text-floodlight-muted mt-1">
              No verified 2026 competition records were matched for {record.name} in the frozen dataset.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {overall.batting && <BattingStatsBlock batting={overall.batting} variant="overall" />}
            {overall.bowling && <BowlingStatsBlock bowling={overall.bowling} variant="overall" />}
            <FieldingStatsBlock fielding={overall.fielding} />

            {record.partial_reasons.length > 0 && (
              <div className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2.5 py-1.5">
                Partial source coverage ({record.partial_reasons.join(', ')}) — missing/NULL values are shown as N/A rather than estimated as zero.
              </div>
            )}

            {record.by_competition.length > 0 && (
              <div className="pt-1 border-t border-night-border/50">
                <button
                  type="button"
                  onClick={() => setShowCompetitions(v => !v)}
                  className="text-[10px] font-bold text-sky-300 hover:text-sky-200 flex items-center gap-1 transition-colors"
                >
                  {showCompetitions ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {showCompetitions ? 'Hide' : 'View'} Competition-Wise Breakdown ({record.by_competition.length})
                  </span>
                </button>

                {showCompetitions && (
                  <div className="mt-2.5 space-y-2">
                    {record.by_competition.map((comp: Ipl2027CompetitionStats) => (
                      <div
                        key={comp.competition}
                        className="rounded-lg bg-night-raised/60 border border-night-border/60 p-2.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div>
                            <div className="text-[11px] font-bold text-floodlight">{comp.competition}</div>
                            <div className="text-[10px] text-floodlight-muted">
                              {comp.team || 'Team unavailable'} · {comp.competition_type}
                            </div>
                            {(comp.source_ref || comp.source_url) && (
                              <div className="text-[9px] text-floodlight-subtle mt-0.5">
                                Source:{' '}
                                {comp.source_url ? (
                                  <a
                                    href={comp.source_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sky-300 hover:underline"
                                  >
                                    {comp.source_ref || comp.source_url}
                                  </a>
                                ) : (
                                  comp.source_ref
                                )}
                              </div>
                            )}
                          </div>
                          <div className="text-right text-[10px] text-floodlight-subtle">
                            <div>
                              {comp.last_match_date
                                ? `Last: ${formatCricketDate(comp.last_match_date)}`
                                : 'Date unavailable'}
                            </div>
                            <div
                              className={`uppercase text-[9px] ${
                                comp.match_confidence === 'HIGH' ? 'text-amber-300' : 'text-turf'
                              }`}
                            >
                              {comp.match_confidence}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                          <div className="bg-night/60 rounded px-2 py-1">
                            <span className="text-floodlight-subtle">Bat: </span>
                            <span className="font-bold text-floodlight">
                              {comp.batting?.runs !== null && comp.batting?.runs !== undefined
                                ? `${comp.batting.runs}r (${fmtStatInt(comp.batting.innings)}i, SR ${fmtStatDec(comp.batting.strike_rate, 1)})`
                                : 'N/A'}
                            </span>
                          </div>
                          <div className="bg-night/60 rounded px-2 py-1">
                            <span className="text-floodlight-subtle">Bowl: </span>
                            <span className="font-bold text-floodlight">
                              {comp.bowling?.wickets !== null && comp.bowling?.wickets !== undefined
                                ? `${comp.bowling.wickets}w (${fmtStatStr(comp.bowling.overs)}ov, Ec ${fmtStatDec(comp.bowling.economy)})`
                                : 'N/A'}
                            </span>
                          </div>
                          <div className="bg-night/60 rounded px-2 py-1">
                            <span className="text-floodlight-subtle">Field: </span>
                            <span className="font-bold text-floodlight">
                              {comp.fielding
                                ? `${fmtStatInt(comp.fielding.catches)}c / ${fmtStatInt(comp.fielding.stumpings)}st / ${fmtStatInt(comp.fielding.run_outs)}ro`
                                : 'N/A'}
                            </span>
                          </div>
                          <div className="bg-night/60 rounded px-2 py-1">
                            <span className="text-floodlight-subtle">Matches: </span>
                            <span className="font-bold text-floodlight">
                              {fmtStatInt(comp.batting?.matches ?? comp.bowling?.matches)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION B – LAST TOURNAMENT */}
      <section
        aria-label="Last Tournament Played"
        className="rounded-xl bg-night-surface/90 border border-night-border p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-night-border/60">
          <h3 className="text-[11px] font-black uppercase tracking-wider text-turf flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>SECTION B – LAST TOURNAMENT</span>
          </h3>
          {lt && (
            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-turf/15 border border-turf/30 text-turf">
              {lt.verification_status === 'VERIFIED_MATCH' ? 'Verified Participation' : lt.verification_status}
            </span>
          )}
        </div>

        {!lt ? (
          <div className="rounded-lg bg-night-raised/60 border border-night-border/50 p-3 text-center text-[11px] text-floodlight-muted">
            Last 2026 tournament information is unavailable for {record.name}.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="rounded-lg bg-night-raised/75 border border-night-border/50 p-2.5 col-span-2 sm:col-span-1">
              <div className="text-[9px] text-floodlight-muted uppercase font-bold">Tournament</div>
              <div className="text-xs sm:text-sm font-black text-floodlight mt-0.5">{lt.tournament_name}</div>
              <div className="text-[10px] text-floodlight-subtle mt-0.5">{lt.competition_type}</div>
            </div>
            <div className="rounded-lg bg-night-raised/75 border border-night-border/50 p-2.5">
              <div className="text-[9px] text-floodlight-muted uppercase font-bold">Team Represented</div>
              <div className="text-xs sm:text-sm font-bold text-flare mt-0.5">
                {lt.team || 'Unavailable'}
              </div>
              <div className="text-[10px] text-floodlight-subtle mt-0.5">Season {lt.season}</div>
            </div>
            <div className="rounded-lg bg-night-raised/75 border border-night-border/50 p-2.5">
              <div className="text-[9px] text-floodlight-muted uppercase font-bold">Last Match Date</div>
              <div className="text-xs sm:text-sm font-bold text-turf mt-0.5">
                {formatCricketDate(lt.last_match_date)}
              </div>
              <div className="text-[10px] text-floodlight-subtle mt-0.5">
                {lt.date_precision === 'exact_match_date'
                  ? 'Exact scorecard date'
                  : lt.date_precision === 'tournament_window_end'
                  ? 'Tournament window end'
                  : 'Date unavailable in source'}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* SECTION C – LAST TOURNAMENT PERFORMANCE */}
      <section
        aria-label="Last Tournament Performance"
        className="rounded-xl bg-night-surface/90 border border-night-border p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-night-border/60">
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>SECTION C – LAST TOURNAMENT PERFORMANCE</span>
            </h3>
            {lt && (
              <p className="text-[10px] text-floodlight-muted mt-0.5">
                {lt.tournament_name} ({lt.season}) — isolated tournament figures only
              </p>
            )}
          </div>
        </div>

        {!lt ? (
          <div className="rounded-lg bg-night-raised/60 border border-night-border/50 p-3 text-center text-[11px] text-floodlight-muted">
            Last tournament performance statistics are unavailable for {record.name}.
          </div>
        ) : (
          <div className="space-y-3">
            {lt.batting ? (
              <BattingStatsBlock batting={lt.batting} variant="tournament" />
            ) : (
              <div className="text-[11px] text-floodlight-subtle bg-night-raised/40 rounded-lg px-3 py-2 border border-night-border/40">
                No batting innings recorded in {lt.tournament_name}.
              </div>
            )}
            {lt.bowling ? (
              <BowlingStatsBlock bowling={lt.bowling} variant="tournament" />
            ) : (
              <div className="text-[11px] text-floodlight-subtle bg-night-raised/40 rounded-lg px-3 py-2 border border-night-border/40">
                No bowling spells recorded in {lt.tournament_name}.
              </div>
            )}
            <FieldingStatsBlock fielding={lt.fielding} />
          </div>
        )}
      </section>
    </div>
  );
};
