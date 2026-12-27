import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  IPL_2027_STATS_BY_MINI_ID,
  IPL_2027_STATS_METADATA,
  computeIpl2027PlayerPoints,
  formatCricketDate,
  getIpl2027CompetitionStats,
  getIpl2027LastTournament,
  getIpl2027Overall2026Stats,
  getIpl2027PlayerRecord,
} from '../../src/shared/ipl-2027-stats';
import {
  IPL_2027_MINI_PLAYERS,
  adaptMini2027RecordToPlayer,
} from '../../src/shared/ipl-2027-mini-data';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';
import { getIplCareerStats, getIplSeasonStats } from '../../src/shared/player-career-data';
import { PlayerDossierModal } from '../../src/components/PlayerDossierModal';
import { PlayerStatsCarousel } from '../../src/components/PlayerStatsCarousel';
import { Dossier2026Sections } from '../../src/components/Ipl2027StatsSections';

describe('IPL 2027 Dataset Integration — Overall 2026 & Last Tournament Performance', () => {
  it('1. Preserves required V2.2 verified deliverables and exact 282-player / 499-competition coverage', () => {
    const v22Dir = path.resolve(process.cwd(), 'IPL_2027_VERIFIED_DATASET_V2_2');
    const expectedFiles = [
      'verified_player_master.csv',
      'verified_competition_history.csv',
      'verified_batting_stats.csv',
      'verified_bowling_stats.csv',
      'verified_fielding_stats.csv',
      'verified_source_mapping.csv',
      'verified_player_registry.json',
      'aggregate_null_completeness_audit.csv',
      'DISCREPANCY_RESOLUTION_REPORT.md',
      'FINAL_AUDIT_REPORT.md',
    ];
    for (const file of expectedFiles) {
      expect(fs.existsSync(path.join(v22Dir, file))).toBe(true);
    }

    const records = Object.values(IPL_2027_STATS_BY_MINI_ID);
    expect(records.length).toBe(282);
    expect(IPL_2027_STATS_METADATA.dataset_version).toBe('IPL_2027_VERIFIED_DATASET_V2_2');
    expect(IPL_2027_STATS_METADATA.coverage_summary.total_players).toBe(282);
    expect(IPL_2027_STATS_METADATA.coverage_summary.with_overall_2026_stats).toBe(258);
    expect(IPL_2027_STATS_METADATA.coverage_summary.complete).toBe(246);
    expect(IPL_2027_STATS_METADATA.coverage_summary.partial).toBe(12);
    expect(IPL_2027_STATS_METADATA.coverage_summary.no_2026_data).toBe(24);
    expect(IPL_2027_STATS_METADATA.coverage_summary.verified_only).toBe(244);
    expect(IPL_2027_STATS_METADATA.coverage_summary.verified_and_high).toBe(2);
    expect(IPL_2027_STATS_METADATA.coverage_summary.high_only).toBe(12);
    expect(IPL_2027_STATS_METADATA.coverage_summary.none).toBe(24);
    expect(IPL_2027_STATS_METADATA.coverage_summary.strict_verified_players).toBe(246);
    expect(IPL_2027_STATS_METADATA.coverage_summary.combined_verified_or_high_players).toBe(258);
    expect(IPL_2027_STATS_METADATA.coverage_summary.competition_records).toBe(499);
    expect(IPL_2027_STATS_METADATA.coverage_summary.batting_records).toBe(465);
    expect(IPL_2027_STATS_METADATA.coverage_summary.bowling_records).toBe(375);
    expect(IPL_2027_STATS_METADATA.coverage_summary.fielding_records).toBe(354);
  });

  it('2. Maps all 282 IPL 2027 auction players cleanly by mini2027 ID, A-ID, and name without duplicating or breaking Mega/PKL', () => {
    for (const mp of IPL_2027_MINI_PLAYERS) {
      const byMini = getIpl2027PlayerRecord(mp.id);
      const expectedAid = `A${String(mp.auctionListNumber).padStart(3, '0')}`;
      const byAid = getIpl2027PlayerRecord(expectedAid);
      const byName = getIpl2027PlayerRecord(mp.fullName);

      expect(byMini).toBeDefined();
      expect(byMini?.mini_id).toBe(mp.id);
      expect(byMini?.auction_id).toBe(expectedAid);
      expect(byMini?.name).toBe(mp.fullName);
      expect(byAid?.mini_id).toBe(mp.id);
      expect(byName?.mini_id).toBe(mp.id);

      const adapted = adaptMini2027RecordToPlayer(mp);
      expect(adapted.id).toBe(mp.id);
      expect(adapted.has_verified_stats).toBe(byMini?.overall_2026 !== null);
    }

    // Preserve Mega Auction (274) and PKL (235) players and historical IPL career records
    expect(ALL_PLAYERS.length).toBe(274);
    expect(ALL_PKL_PLAYERS.length).toBe(235);
    expect(getIpl2027PlayerRecord(ALL_PKL_PLAYERS[0])).toBeUndefined();
    expect(getIplCareerStats('p-224').runs).toBeGreaterThan(8000);
    expect(getIplSeasonStats('p-224').runs).toBe(675);
  });

  it('3. Ashwin Hebbar (mini2027-090 / A090): verifies Overall 2026 stats, chronological Last Tournament (SMAT), and isolated SMAT stats', () => {
    const rec = getIpl2027PlayerRecord('mini2027-090');
    expect(rec).toBeDefined();
    expect(rec?.auction_id).toBe('A090');
    expect(rec?.name).toBe('Ashwin Hebbar');
    expect(rec?.data_status).toBe('COMPLETE');
    expect(rec?.verification_confidence).toBe('VERIFIED_ONLY');
    expect(rec?.is_strict_verified).toBe(true);
    expect(rec?.competitions).toEqual(['Syed Mushtaq Ali Trophy', 'Andhra Premier League 2026']);

    // Overall 2026 Batting (SMAT + APL combined from underlying totals)
    const overallBat = rec?.overall_2026?.batting;
    expect(overallBat?.matches).toBe(20);
    expect(overallBat?.innings).toBe(18);
    expect(overallBat?.not_outs).toBe(2);
    expect(overallBat?.runs).toBe(865);
    expect(overallBat?.balls).toBe(439);
    expect(overallBat?.high_score).toBe('130');
    expect(overallBat?.average).toBe(54.06);
    expect(overallBat?.strike_rate).toBe(197.04);
    expect(overallBat?.fifties).toBe(5);
    expect(overallBat?.hundreds).toBe(2);
    expect(overallBat?.fours).toBe(78);
    expect(overallBat?.sixes).toBe(49);
    expect(overallBat?.ducks).toBeNull(); // Unavailable in state league -> never fabricated

    // Overall 2026 Fielding
    expect(rec?.overall_2026?.fielding).toEqual({
      catches: 3,
      stumpings: 0,
      run_outs: 1,
      note: 'NULL-safe aggregate across captured competitions',
    });

    // Chronological Last Tournament: SMAT (Dec 2026) after APL (Jun 2026)
    const lt = getIpl2027LastTournament('A090');
    expect(lt).not.toBeNull();
    expect(lt?.tournament_name).toBe('Syed Mushtaq Ali Trophy');
    expect(lt?.competition_type).toBe('Domestic T20');
    expect(lt?.season).toBe('2026/27');
    expect(lt?.team).toBe('Andhra');
    expect(lt?.last_match_date).toBe('2026-12-06');
    expect(lt?.date_precision).toBe('exact_match_date');
    expect(lt?.verification_status).toBe('VERIFIED_MATCH');

    // Last Tournament Performance (must reflect ONLY SMAT, not combined 865 runs)
    expect(lt?.batting?.matches).toBe(11);
    expect(lt?.batting?.innings).toBe(9);
    expect(lt?.batting?.runs).toBe(305);
    expect(lt?.batting?.balls).toBe(173);
    expect(lt?.batting?.high_score).toBe('66');
    expect(lt?.batting?.average).toBe(43.57);
    expect(lt?.batting?.strike_rate).toBe(176.3);
    expect(lt?.batting?.fifties).toBe(2);
    expect(lt?.batting?.hundreds).toBe(0);
    expect(lt?.batting?.fours).toBe(23);
    expect(lt?.batting?.sixes).toBe(14);
    expect(lt?.batting?.ducks).toBe(1);
    expect(lt?.fielding?.catches).toBe(3);
    expect(lt?.fielding?.run_outs).toBe(1);
  });

  it('4. Verifies chronological Last Tournament selection across multiple competitions (non-alphabetical, non-row-order)', () => {
    // Bevon Jacobs (A001): T20Is (last 2026-11-01) > PSL (Apr 2026) > Super Smash (Jan 2026)
    const jacobs = getIpl2027LastTournament('mini2027-001');
    expect(jacobs?.tournament_name).toBe('T20 Internationals');
    expect(jacobs?.last_match_date).toBe('2026-11-01');
    expect(jacobs?.batting?.runs).toBe(255); // T20Is only, not 609 overall

    // Mayank Markande (A069): verified chronological selection in V2.2
    const markande = getIpl2027LastTournament('A069');
    expect(markande?.tournament_name).toBe('IPL 2026');
    expect(markande?.last_match_date).toBe('2026-04-12');
    expect(markande?.date_precision).toBe('exact_match_date');

    // Naman Tiwari (A059): UP T20 League 2026 (state league window)
    const tiwari = getIpl2027LastTournament('A059');
    expect(tiwari?.tournament_name).toBe('UP T20 League 2026');
    expect(tiwari?.date_precision).toBe('unavailable');

    // Mohammad Nabi (A131): ILT20 (2026/27) (2026-12-08) > CPL > BPL
    const nabi = getIpl2027LastTournament('A131');
    expect(nabi?.tournament_name).toBe('ILT20 (2026/27)');
    expect(nabi?.last_match_date).toBe('2026-12-08');
  });

  it('5. Verifies bowling aggregation, five-ball vs six-ball equivalent conventions, and best bowling selection', () => {
    // Rachin Ravindra (A013): played The Hundred (5-ball sets) + T20Is + MLC + SMAT
    const rachin = getIpl2027PlayerRecord('A013');
    expect(rachin?.overall_2026?.bowling).not.toBeNull();
    expect(rachin?.overall_2026?.bowling?.balls).toBe(317);
    expect(rachin?.overall_2026?.bowling?.overs).toBe('52.5');
    expect(rachin?.overall_2026?.bowling?.overs_basis).toBe('mixed_5ball_hundred_and_6ball_t20_normalized_to_6ball');
    expect(rachin?.overall_2026?.bowling?.runs_conceded).toBe(434);
    expect(rachin?.overall_2026?.bowling?.wickets).toBe(30);
    expect(rachin?.overall_2026?.bowling?.economy).toBe(8.21);
    expect(rachin?.overall_2026?.bowling?.average).toBe(14.47);
    expect(rachin?.overall_2026?.bowling?.strike_rate).toBe(10.57);
    expect(rachin?.overall_2026?.bowling?.best).toBe('4/27');

    // Last Tournament for Rachin is The Hundred (2026-08-12) using native 5-ball sets
    expect(rachin?.last_tournament?.tournament_name).toBe('The Hundred');
    expect(rachin?.last_tournament?.bowling?.balls_per_over).toBe(5);
    expect(rachin?.last_tournament?.bowling?.overs_basis).toBe('hundred_5_ball_sets');
    expect(rachin?.last_tournament?.bowling?.overs).toBe('19.0');
    expect(rachin?.last_tournament?.bowling?.economy).toBe(7.47);
  });

  it('6. Preserves NULL-safe overall aggregates (A004 Karun Nair), rejects zero substitution, and handles NO_2026_DATA gracefully', () => {
    // A004 Karun Nair: Maharaja Trophy has hundreds=NULL, ducks=NULL -> overall must preserve NULL
    const karun = getIpl2027PlayerRecord('A004');
    expect(karun?.overall_2026?.batting?.runs).toBe(549);
    expect(karun?.overall_2026?.batting?.fifties).toBe(5);
    expect(karun?.overall_2026?.batting?.hundreds).toBeNull();
    expect(karun?.overall_2026?.batting?.ducks).toBeNull();

    // A170 Pranav Ragavendra: genuine 0 runs in TNPL preserved as 0, incomplete 4W/5W preserved as null
    const pranav = getIpl2027PlayerRecord('A170');
    expect(pranav?.overall_2026?.batting?.runs).toBe(0);
    expect(pranav?.overall_2026?.bowling?.wickets).toBe(1);
    expect(pranav?.overall_2026?.bowling?.four_w).toBeNull();

    // Deepak Hooda (A009): state-league unknown not_outs -> null average, never negative
    const hooda = getIpl2027PlayerRecord('A009');
    expect(hooda?.overall_2026?.batting?.runs).toBe(220);
    expect(hooda?.overall_2026?.batting?.not_outs).toBeNull();
    expect(hooda?.overall_2026?.batting?.average).toBeNull();
    expect(hooda?.overall_2026?.batting?.strike_rate).toBe(152.78);

    // Robin Minz (A110): Jharkhand T20 + SMAT combined valid average
    const minz = getIpl2027PlayerRecord('A110');
    expect(minz?.overall_2026?.batting?.runs).toBe(217);
    expect(minz?.overall_2026?.batting?.innings).toBe(12);
    expect(minz?.overall_2026?.batting?.not_outs).toBe(2);
    expect(minz?.overall_2026?.batting?.average).toBe(21.7);

    // Every verified player has zero negative averages, zero negative economies, and unique (competition, season) keys
    for (const rec of Object.values(IPL_2027_STATS_BY_MINI_ID)) {
      const comps = getIpl2027CompetitionStats(rec.mini_id).map(c => `${c.competition}::${c.season}`);
      expect(new Set(comps).size).toBe(comps.length);
      if (rec.overall_2026?.batting?.average !== null && rec.overall_2026?.batting?.average !== undefined) {
        expect(rec.overall_2026.batting.average).toBeGreaterThanOrEqual(0);
      }
      if (rec.overall_2026?.bowling?.economy !== null && rec.overall_2026?.bowling?.economy !== undefined) {
        expect(rec.overall_2026.bowling.economy).toBeGreaterThanOrEqual(0);
      }
    }

    // NO_2026_DATA player (e.g., Ben Stokes A008): null overall & null last_tournament, no fabricated zeros
    const stokes = getIpl2027PlayerRecord('A008');
    expect(stokes?.data_status).toBe('NO_2026_DATA');
    expect(stokes?.verification_confidence).toBe('NONE');
    expect(getIpl2027Overall2026Stats('A008')).toBeNull();
    expect(getIpl2027LastTournament('A008')).toBeNull();
    expect(computeIpl2027PlayerPoints(stokes, 20_000_000)).toBe(680);
    expect(formatCricketDate(null)).toBe('Unavailable');
    expect(formatCricketDate('2026-12-06')).toBe('06 Dec 2026');
  });

  it('7. Verifies UI components export cleanly and contain Section A, Section B, and Section C headings', () => {
    expect(typeof PlayerDossierModal).toBe('function');
    expect(typeof PlayerStatsCarousel).toBe('function');
    expect(typeof Dossier2026Sections).toBe('function');

    const sectionsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/Ipl2027StatsSections.tsx'),
      'utf-8'
    );
    const carouselSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/PlayerStatsCarousel.tsx'),
      'utf-8'
    );
    const dossierSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/PlayerDossierModal.tsx'),
      'utf-8'
    );

    expect(sectionsSrc).toContain('SECTION A – OVERALL 2026 STATS');
    expect(sectionsSrc).toContain('SECTION B – LAST TOURNAMENT');
    expect(sectionsSrc).toContain('SECTION C – LAST TOURNAMENT PERFORMANCE');
    expect(carouselSrc).toContain('SECTION A – OVERALL 2026 STATS');
    expect(carouselSrc).toContain('SECTION B – LAST TOURNAMENT');
    expect(carouselSrc).toContain('SECTION C – LAST TOURNAMENT PERFORMANCE');
    expect(dossierSrc).toContain('Dossier2026Sections');
  });
});
