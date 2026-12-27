import 'dotenv/config';
import { describe, it, expect, beforeAll } from 'vitest';
import { NextRequest } from 'next/server';
import { prisma } from '../../src/lib/db';
import {
  assertSafeDatabaseUrl,
  importIpl2027V22ToDatabase,
} from '../../scripts/import_ipl_2027_v2_2_to_db';
import { loadIpl2027PlayerStatsDynamic } from '../../src/lib/ipl-2027-stats-loader';
import { GET as getPlayerStatsRoute } from '../../src/app/api/players/[id]/stats/route';

describe('Phase 2 & 3: MySQL V2.2 Dataset Integration, Constraints & Dynamic API Loader', () => {
  beforeAll(async () => {
    await importIpl2027V22ToDatabase(prisma);
  });

  it('1. Enforces production and primary-dev database import safety guards', () => {
    expect(() =>
      assertSafeDatabaseUrl('mysql://user:pass@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/ipl_auction')
    ).toThrow(/Refusing import against non-local database host/i);

    expect(() =>
      assertSafeDatabaseUrl('mysql://root:@localhost:3306/ipl_auction')
    ).toThrow(/Refusing automatic import into primary dev DB/i);

    expect(assertSafeDatabaseUrl('mysql://root:@localhost:3306/ipl_auction_test')).toEqual({
      host: 'localhost',
      database: 'ipl_auction_test',
    });
  });

  it('2. Executes idempotent V2.2 re-import with zero duplicate or changed rows', async () => {
    const secondRun = await importIpl2027V22ToDatabase(prisma);
    expect(secondRun.total_players).toBe(282);
    expect(secondRun.competitions_total).toBe(499);
    expect(secondRun.players_created).toBe(0);
    expect(secondRun.players_updated).toBe(0);
    expect(secondRun.players_unchanged).toBe(282);
    expect(secondRun.players_failed).toBe(0);
    expect(secondRun.competitions_created).toBe(0);
    expect(secondRun.competitions_updated).toBe(0);
    expect(secondRun.competitions_unchanged).toBe(499);
    expect(secondRun.duplicates_prevented).toBe(0);
    expect(secondRun.null_overall_fields_preserved).toBe(846);
    expect(secondRun.null_competition_fields_preserved).toBe(1062);
  });

  it('3. Verifies exact V2.2 counts, confidence tiers, and NULL-safe records inside MySQL tables', async () => {
    const totalPlayers = await prisma.ipl2027PlayerStat.count();
    const totalComps = await prisma.ipl2027CompetitionRecord.count();
    expect(totalPlayers).toBe(282);
    expect(totalComps).toBe(499);

    const grouped = await prisma.ipl2027PlayerStat.groupBy({
      by: ['verification_confidence'],
      _count: { auction_id: true },
    });
    const countsByConfidence = Object.fromEntries(
      grouped.map((g) => [g.verification_confidence, g._count.auction_id])
    );
    expect(countsByConfidence).toEqual({
      VERIFIED_ONLY: 244,
      VERIFIED_AND_HIGH: 2,
      HIGH_ONLY: 12,
      NONE: 24,
    });

    // A004 Karun Nair preserves NULL hundreds and NULL ducks in DB
    const karun = await prisma.ipl2027PlayerStat.findUnique({
      where: { auction_id: 'A004' },
      include: { competition_records: true },
    });
    expect(karun?.name).toBe('Karun Nair');
    expect((karun?.overall_2026 as any)?.batting?.runs).toBe(549);
    expect((karun?.overall_2026 as any)?.batting?.hundreds).toBeNull();
    expect((karun?.overall_2026 as any)?.batting?.ducks).toBeNull();
    expect(karun?.competition_records.length).toBe(3);

    // A170 Pranav Ragavendra preserves genuine 0 runs in DB (not NULL)
    const pranav = await prisma.ipl2027PlayerStat.findUnique({
      where: { auction_id: 'A170' },
    });
    expect((pranav?.overall_2026 as any)?.batting?.runs).toBe(0);
    expect((pranav?.overall_2026 as any)?.bowling?.four_w).toBeNull();

    // A008 Ben Stokes preserves NULL overall_2026 & last_tournament
    const stokes = await prisma.ipl2027PlayerStat.findUnique({
      where: { auction_id: 'A008' },
    });
    expect(stokes?.data_status).toBe('NO_2026_DATA');
    expect(stokes?.overall_2026).toBeNull();
    expect(stokes?.last_tournament).toBeNull();
  });

  it('4. Enforces foreign key constraint and transaction rollback cleanly on Ipl2027CompetitionRecord', async () => {
    await expect(
      prisma.ipl2027CompetitionRecord.create({
        data: {
          auction_id: 'Z999',
          competition: 'Invalid League',
          season: '2026',
          competition_type: 'T20',
          source_type: 'cricsheet',
          confidence: 'VERIFIED',
          date_precision: 'unavailable',
        },
      })
    ).rejects.toThrow();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.ipl2027PlayerStat.update({
          where: { auction_id: 'A008' },
          data: { source_count: 99 },
        });
        throw new Error('Intentional rollback test');
      })
    ).rejects.toThrow('Intentional rollback test');

    const stokesAfter = await prisma.ipl2027PlayerStat.findUnique({
      where: { auction_id: 'A008' },
    });
    expect(stokesAfter?.source_count).toBe(0);
  });

  it('5. Loads statistics dynamically from MySQL via loader and /api/players/[id]/stats route', async () => {
    const loadedByMini = await loadIpl2027PlayerStatsDynamic('mini2027-004');
    expect(loadedByMini?.source).toBe('mysql');
    expect(loadedByMini?.record.auction_id).toBe('A004');
    expect(loadedByMini?.record.overall_2026?.batting?.hundreds).toBeNull();
    expect(loadedByMini?.record.overall_2026?.batting?.ducks).toBeNull();

    const loadedByAid = await loadIpl2027PlayerStatsDynamic('A078');
    expect(loadedByAid?.source).toBe('mysql');
    expect(loadedByAid?.record.name).toBe('Wiaan Mulder');
    expect(loadedByAid?.record.overall_2026?.bowling?.wickets).toBe(25);

    const res = await getPlayerStatsRoute(
      new NextRequest('http://localhost/api/players/mini2027-004/stats'),
      { params: Promise.resolve({ id: 'mini2027-004' }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.auction_id).toBe('A004');
    expect(body.canonical_name).toBe('Karun Nair');
    expect(body.verification_confidence).toBe('VERIFIED_ONLY');
    expect(body.is_strict_verified).toBe(true);
    expect(body.dataset_version).toBe('IPL_2027_VERIFIED_DATASET_V2_2');
    expect(body.stats_source).toBe('mysql');
    expect(body.overall_2026?.batting?.hundreds).toBeNull();
    expect(body.overall_2026?.batting?.ducks).toBeNull();
  });
});
