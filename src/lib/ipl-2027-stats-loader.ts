import { prisma } from './db';
import { getIpl2027PlayerRecord } from '../shared/ipl-2027-stats';
import type {
  Ipl2027CompetitionStats,
  Ipl2027DataStatus,
  Ipl2027DatePrecision,
  Ipl2027LastTournamentInfo,
  Ipl2027Overall2026Stats,
  Ipl2027PlayerStatsRecord,
  Ipl2027VerificationConfidence,
} from '../shared/types';

export interface LoadedIpl2027PlayerStats {
  record: Ipl2027PlayerStatsRecord;
  source: 'mysql' | 'registry_v2_2';
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => String(v)) : [];
}

/**
 * Dynamically loads a player's IPL 2027 V2.2 statistics from MySQL (`ipl_2027_player_stats` +
 * `ipl_2027_competition_records`), falling back cleanly to the bundled V2.2 JSON registry when
 * MySQL is unreachable or not yet seeded.
 */
export async function loadIpl2027PlayerStatsDynamic(
  rawIdentifier: string
): Promise<LoadedIpl2027PlayerStats | null> {
  const trimmed = (rawIdentifier || '').trim();
  if (!trimmed) return null;

  const fallbackRecord = getIpl2027PlayerRecord(trimmed);
  const candidateAuctionId =
    fallbackRecord?.auction_id ||
    (/^A\d{3}$/i.test(trimmed) ? trimmed.toUpperCase() : undefined);

  try {
    const dbRow = await prisma.ipl2027PlayerStat.findFirst({
      where: {
        OR: [
          { mini_id: trimmed },
          ...(candidateAuctionId ? [{ auction_id: candidateAuctionId }] : []),
        ],
      },
      include: {
        competition_records: true,
      },
    });

    if (dbRow) {
      const byCompetition: Ipl2027CompetitionStats[] = dbRow.competition_records.map(
        (comp) => ({
          competition: comp.competition,
          competition_type: comp.competition_type,
          season: comp.season,
          team: comp.team || '',
          source_type: comp.source_type === 'state_league' ? 'state_league' : 'cricsheet',
          match_confidence: comp.confidence,
          verification_status:
            comp.confidence === 'VERIFIED'
              ? 'VERIFIED_MATCH'
              : 'HIGH_CONFIDENCE_MATCH',
          source_url: comp.source_url || '',
          source_ref: comp.source_ref ?? null,
          source_player_id: comp.source_player_id ?? null,
          first_match_date: comp.first_date ?? null,
          last_match_date: comp.last_date ?? null,
          date_precision: (comp.date_precision || 'unavailable') as Ipl2027DatePrecision,
          batting: (comp.batting as Ipl2027CompetitionStats['batting']) ?? null,
          bowling: (comp.bowling as Ipl2027CompetitionStats['bowling']) ?? null,
          fielding: (comp.fielding as Ipl2027CompetitionStats['fielding']) ?? null,
        })
      );

      const record: Ipl2027PlayerStatsRecord = {
        mini_id: dbRow.mini_id,
        auction_id: dbRow.auction_id,
        name: dbRow.name,
        country: dbRow.country,
        role: dbRow.role,
        state_association: dbRow.state_association ?? null,
        data_status: dbRow.data_status as Ipl2027DataStatus,
        verification_confidence: dbRow.verification_confidence as Ipl2027VerificationConfidence,
        is_strict_verified: dbRow.is_strict_verified,
        strict_verified_competitions: asStringArray(dbRow.strict_verified_competitions),
        high_confidence_competitions: asStringArray(dbRow.high_confidence_competitions),
        partial_reasons: asStringArray(dbRow.partial_reasons),
        coverage_note:
          fallbackRecord?.coverage_note ||
          'V2.2 NULL-safe verified statistics: incomplete competition counts preserve NULL instead of fabricating zero.',
        source_count: dbRow.source_count,
        competitions: asStringArray(dbRow.competitions),
        overall_2026: (dbRow.overall_2026 as unknown as Ipl2027Overall2026Stats) ?? null,
        last_tournament: (dbRow.last_tournament as unknown as Ipl2027LastTournamentInfo) ?? null,
        by_competition: byCompetition,
      };

      return { record, source: 'mysql' };
    }
  } catch {
    // Graceful fallback to static V2.2 registry when DB is unavailable or unmigrated
  }

  if (!fallbackRecord) return null;
  return { record: fallbackRecord, source: 'registry_v2_2' };
}
