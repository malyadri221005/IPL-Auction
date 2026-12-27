import { Prisma, PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

export interface ImportReport {
  database_host: string;
  database_name: string;
  dataset_version: string;
  total_players: number;
  players_created: number;
  players_updated: number;
  players_unchanged: number;
  players_failed: number;
  competitions_total: number;
  competitions_created: number;
  competitions_updated: number;
  competitions_unchanged: number;
  duplicates_prevented: number;
  null_overall_fields_preserved: number;
  null_competition_fields_preserved: number;
}

interface RegistryPlayer {
  mini_id: string;
  auction_id: string;
  name: string;
  country: string;
  role: string;
  state_association?: string | null;
  data_status: string;
  verification_confidence: string;
  is_strict_verified: boolean;
  strict_verified_competitions: string[];
  high_confidence_competitions: string[];
  partial_reasons: string[];
  source_count: number;
  competitions: string[];
  overall_2026: Record<string, unknown> | null;
  last_tournament: Record<string, unknown> | null;
  by_competition: Array<{
    competition: string;
    competition_type: string;
    season: string;
    team: string;
    source_type: string;
    match_confidence: string;
    source_player_id?: string | null;
    source_url?: string | null;
    source_ref?: string | null;
    first_match_date?: string | null;
    last_match_date?: string | null;
    date_precision: string;
    batting: Record<string, unknown> | null;
    bowling: Record<string, unknown> | null;
    fielding: Record<string, unknown> | null;
  }>;
}

function countNullValues(obj: unknown): number {
  if (obj === null) return 1;
  if (Array.isArray(obj)) {
    return obj.reduce((acc, item) => acc + countNullValues(item), 0);
  }
  if (typeof obj === 'object' && obj !== undefined) {
    return Object.values(obj as Record<string, unknown>).reduce<number>(
      (acc, val) => acc + countNullValues(val),
      0
    );
  }
  return 0;
}

function stableJson(val: unknown): string {
  return JSON.stringify(val ?? null);
}

function toNullableJson(
  val: unknown
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput {
  if (val === null || val === undefined) {
    return Prisma.JsonNull;
  }
  return val as Prisma.InputJsonValue;
}

export function assertSafeDatabaseUrl(dbUrl: string | undefined): {
  host: string;
  database: string;
} {
  if (!dbUrl) {
    throw new Error('DATABASE_URL is not configured.');
  }
  const parsed = new URL(dbUrl);
  const host = parsed.hostname.toLowerCase();
  const database = parsed.pathname.replace(/^\//, '');
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  if (!isLocal && process.env.ALLOW_PROD_IMPORT !== 'true') {
    throw new Error(
      `Refusing import against non-local database host "${host}". Set ALLOW_PROD_IMPORT=true only for explicit approved production imports.`
    );
  }
  if (database === 'ipl_auction' && process.env.ALLOW_DEV_DB_IMPORT !== 'true') {
    throw new Error(
      'Refusing automatic import into primary dev DB "ipl_auction" unless ALLOW_DEV_DB_IMPORT=true.'
    );
  }
  return { host, database };
}

export async function importIpl2027V22ToDatabase(
  prisma: PrismaClient,
  registryPath = path.join(
    process.cwd(),
    'src',
    'shared',
    'ipl-2027-stats-registry-v2-2.json'
  )
): Promise<ImportReport> {
  const { host, database } = assertSafeDatabaseUrl(process.env.DATABASE_URL);
  const raw = JSON.parse(fs.readFileSync(registryPath, 'utf-8')) as {
    metadata: { dataset_version: string };
    players: Record<string, RegistryPlayer>;
  };

  const report: ImportReport = {
    database_host: host,
    database_name: database,
    dataset_version: raw.metadata.dataset_version,
    total_players: 0,
    players_created: 0,
    players_updated: 0,
    players_unchanged: 0,
    players_failed: 0,
    competitions_total: 0,
    competitions_created: 0,
    competitions_updated: 0,
    competitions_unchanged: 0,
    duplicates_prevented: 0,
    null_overall_fields_preserved: 0,
    null_competition_fields_preserved: 0,
  };

  const players = Object.values(raw.players).sort((a, b) =>
    a.auction_id.localeCompare(b.auction_id)
  );

  for (const p of players) {
    report.total_players += 1;
    report.null_overall_fields_preserved += countNullValues(p.overall_2026);
    for (const c of p.by_competition) {
      report.competitions_total += 1;
      report.null_competition_fields_preserved +=
        countNullValues(c.batting) +
        countNullValues(c.bowling) +
        countNullValues(c.fielding);
    }

    try {
      await prisma.$transaction(async (tx) => {
        const existing = await tx.ipl2027PlayerStat.findUnique({
          where: { auction_id: p.auction_id },
          include: { competition_records: true },
        });

        const playerPayload = {
          mini_id: p.mini_id,
          name: p.name,
          country: p.country,
          role: p.role,
          state_association: p.state_association ?? null,
          data_status: p.data_status,
          verification_confidence: p.verification_confidence,
          is_strict_verified: p.is_strict_verified,
          strict_verified_competitions: p.strict_verified_competitions,
          high_confidence_competitions: p.high_confidence_competitions,
          source_count: p.source_count,
          competitions: p.competitions,
          overall_2026: toNullableJson(p.overall_2026),
          last_tournament: toNullableJson(p.last_tournament),
          partial_reasons: p.partial_reasons,
          dataset_version: raw.metadata.dataset_version,
        };

        if (!existing) {
          await tx.ipl2027PlayerStat.create({
            data: {
              auction_id: p.auction_id,
              ...playerPayload,
            },
          });
          report.players_created += 1;
        } else {
          const isUnchanged =
            existing.mini_id === playerPayload.mini_id &&
            existing.name === playerPayload.name &&
            existing.country === playerPayload.country &&
            existing.role === playerPayload.role &&
            (existing.state_association ?? null) === playerPayload.state_association &&
            existing.data_status === playerPayload.data_status &&
            existing.verification_confidence === playerPayload.verification_confidence &&
            existing.is_strict_verified === playerPayload.is_strict_verified &&
            existing.source_count === playerPayload.source_count &&
            existing.dataset_version === playerPayload.dataset_version &&
            stableJson(existing.competitions) === stableJson(p.competitions) &&
            stableJson(existing.overall_2026) === stableJson(p.overall_2026) &&
            stableJson(existing.last_tournament) === stableJson(p.last_tournament) &&
            stableJson(existing.partial_reasons) === stableJson(p.partial_reasons);

          if (isUnchanged) {
            report.players_unchanged += 1;
          } else {
            await tx.ipl2027PlayerStat.update({
              where: { auction_id: p.auction_id },
              data: playerPayload,
            });
            report.players_updated += 1;
          }
        }

        const existingByKey = new Map(
          (existing?.competition_records ?? []).map((r) => [
            `${r.competition}::${r.season}`,
            r,
          ])
        );

        const seenKeys = new Set<string>();
        for (const c of p.by_competition) {
          const key = `${c.competition}::${c.season}`;
          if (seenKeys.has(key)) {
            report.duplicates_prevented += 1;
            continue;
          }
          seenKeys.add(key);

          const bat = c.batting as { matches?: number | null } | null;
          const bowl = c.bowling as { matches?: number | null } | null;
          const matches = bat?.matches ?? bowl?.matches ?? null;

          const compPayload = {
            competition_type: c.competition_type,
            source_type: c.source_type,
            confidence: c.match_confidence,
            source_player_id: c.source_player_id ?? null,
            source_url: c.source_url ?? null,
            source_ref: c.source_ref ?? null,
            team: c.team ?? null,
            first_date: c.first_match_date ?? null,
            last_date: c.last_match_date ?? null,
            date_precision: c.date_precision,
            matches,
            batting: toNullableJson(c.batting),
            bowling: toNullableJson(c.bowling),
            fielding: toNullableJson(c.fielding),
          };

          const existingComp = existingByKey.get(key);
          if (!existingComp) {
            await tx.ipl2027CompetitionRecord.create({
              data: {
                auction_id: p.auction_id,
                competition: c.competition,
                season: c.season,
                ...compPayload,
              },
            });
            report.competitions_created += 1;
          } else {
            const compUnchanged =
              existingComp.competition_type === compPayload.competition_type &&
              existingComp.source_type === compPayload.source_type &&
              existingComp.confidence === compPayload.confidence &&
              (existingComp.source_player_id ?? null) === compPayload.source_player_id &&
              (existingComp.source_url ?? null) === compPayload.source_url &&
              (existingComp.source_ref ?? null) === compPayload.source_ref &&
              (existingComp.team ?? null) === compPayload.team &&
              (existingComp.first_date ?? null) === compPayload.first_date &&
              (existingComp.last_date ?? null) === compPayload.last_date &&
              existingComp.date_precision === compPayload.date_precision &&
              (existingComp.matches ?? null) === compPayload.matches &&
              stableJson(existingComp.batting) === stableJson(c.batting) &&
              stableJson(existingComp.bowling) === stableJson(c.bowling) &&
              stableJson(existingComp.fielding) === stableJson(c.fielding);

            if (compUnchanged) {
              report.competitions_unchanged += 1;
            } else {
              await tx.ipl2027CompetitionRecord.update({
                where: { id: existingComp.id },
                data: compPayload,
              });
              report.competitions_updated += 1;
            }
          }
        }
      });
    } catch (err) {
      report.players_failed += 1;
      console.error(`Failed importing ${p.auction_id} (${p.name}):`, err);
    }
  }

  return report;
}

async function runCli() {
  const prisma = new PrismaClient();
  try {
    const first = await importIpl2027V22ToDatabase(prisma);
    console.log('RUN 1 (Initial Import):', JSON.stringify(first, null, 2));
    const second = await importIpl2027V22ToDatabase(prisma);
    console.log('RUN 2 (Idempotency Check):', JSON.stringify(second, null, 2));
    if (first.players_failed > 0 || second.players_failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
