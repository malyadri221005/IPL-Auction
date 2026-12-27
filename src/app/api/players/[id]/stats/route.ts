import { NextRequest, NextResponse } from 'next/server';
import { getPlayerById } from '../../../../../shared/player-data';
import { getPklPlayerById, getPklPlayerStats } from '../../../../../shared/pkl-player-data';
import {
  getIplCareerStats,
  getIplSeasonStats,
  resolvePlayerId,
} from '../../../../../shared/player-career-data';
import { getIpl2027PlayerRecord } from '../../../../../shared/ipl-2027-stats';
import { getMini2027PlayerById } from '../../../../../shared/ipl-2027-mini-backend';
import { loadIpl2027PlayerStatsDynamic } from '../../../../../lib/ipl-2027-stats-loader';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const rawId = decodeURIComponent(id || '').trim();
    if (!rawId) {
      return NextResponse.json(
        { error: 'Missing player identifier', status: 'MAPPING_ERROR' },
        { status: 400 }
      );
    }

    const loaded2027 = await loadIpl2027PlayerStatsDynamic(rawId);
    const ipl2027Record = loaded2027?.record;
    const miniPlayer = ipl2027Record ? getMini2027PlayerById(ipl2027Record.mini_id) : undefined;
    const resolvedId = resolvePlayerId(rawId) || rawId;
    const player = getPlayerById(resolvedId);
    const preferIpl2027 =
      rawId.startsWith('mini2027-') || /^A\d{3}$/i.test(rawId) || !player;

    if (preferIpl2027 && ipl2027Record) {
      const career = getIplCareerStats(ipl2027Record.name);
      const season = getIplSeasonStats(ipl2027Record.name);
      return NextResponse.json(
        {
          player_id: ipl2027Record.mini_id,
          auction_id: ipl2027Record.auction_id,
          canonical_name: ipl2027Record.name,
          role: miniPlayer?.role || ipl2027Record.role,
          nationality: ipl2027Record.country,
          state_association: ipl2027Record.state_association ?? null,
          status: ipl2027Record.data_status,
          verification_confidence: ipl2027Record.verification_confidence ?? null,
          is_strict_verified: Boolean(ipl2027Record.is_strict_verified),
          strict_verified_competitions: ipl2027Record.strict_verified_competitions ?? [],
          high_confidence_competitions: ipl2027Record.high_confidence_competitions ?? [],
          partial_reasons: ipl2027Record.partial_reasons ?? [],
          dataset_version: 'IPL_2027_VERIFIED_DATASET_V2_2',
          stats_source: loaded2027?.source || 'registry_v2_2',
          overall_2026: ipl2027Record.overall_2026,
          last_tournament: ipl2027Record.last_tournament,
          by_competition: ipl2027Record.by_competition,
          competitions: ipl2027Record.competitions,
          career: career.has_ipl_career ? career : null,
          season_2026: season.has_season_stats ? season : null,
        },
        {
          status: 200,
          headers: {
            'Cache-Control': 'public, max-age=300, s-maxage=300',
          },
        }
      );
    }

    if (!player) {
      const pklPlayer = getPklPlayerById(rawId);
      if (pklPlayer) {
        const pklStats = getPklPlayerStats(pklPlayer.id);
        return NextResponse.json(
          {
            player_id: pklPlayer.id,
            canonical_name: pklPlayer.name,
            role: pklPlayer.role,
            position_detail: pklPlayer.position_detail,
            nationality: pklPlayer.nationality || pklPlayer.country,
            team: pklPlayer.team,
            sport: 'PKL',
            status: pklStats?.data_status || 'VERIFIED_S12',
            career: pklStats?.career || null,
            season_12: pklStats?.season_12 || null,
            stats_2026: pklPlayer.stats_2026,
          },
          {
            status: 200,
            headers: {
              'Cache-Control': 'public, max-age=3600, s-maxage=3600',
            },
          }
        );
      }

      return NextResponse.json(
        {
          error: `Player '${rawId}' not found in database registry`,
          status: 'MAPPING_ERROR',
        },
        { status: 404 }
      );
    }

    const career = getIplCareerStats(resolvedId);
    const season = getIplSeasonStats(resolvedId);

    const overallStatus =
      career.status === 'GENUINE_IPL_DEBUTANT'
        ? 'GENUINE_IPL_DEBUTANT'
        : career.status || 'VERIFIED';

    return NextResponse.json(
      {
        player_id: player.id,
        canonical_name: player.name,
        role: player.role,
        nationality: player.nationality || player.country,
        team: player.team,
        status: overallStatus,
        career,
        season_2026: season,
        ...(ipl2027Record
          ? {
              auction_id: ipl2027Record.auction_id,
              ipl_2027_data_status: ipl2027Record.data_status,
              overall_2026: ipl2027Record.overall_2026,
              last_tournament: ipl2027Record.last_tournament,
              by_competition: ipl2027Record.by_competition,
              competitions: ipl2027Record.competitions,
            }
          : {}),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Internal server error', status: 'DATA_UNAVAILABLE' },
      { status: 500 }
    );
  }
}
