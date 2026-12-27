import fs from 'fs';
import path from 'path';
import {
  assertConnectedToMegaAuctionDb,
  disconnectMegaAuctionPrisma,
  getMegaAuctionPrisma,
} from './database';
import { EXPORTS_DIR, OUTPUT_DIR, ensureDir } from './shared-fetch';

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeCsv(filePath: string, headers: string[], rows: Array<Array<unknown>>): void {
  ensureDir(path.dirname(filePath));
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf-8');
}

async function main(): Promise<void> {
  const client = getMegaAuctionPrisma();
  try {
    const activeDb = await assertConnectedToMegaAuctionDb(client);
    console.log(`[EXPORT] Connected to verified database: ${activeDb}`);

    const teamsDir = path.join(OUTPUT_DIR, 'teams');
    ensureDir(teamsDir);

    const teams = await client.megaAuctionTeam.findMany({
      orderBy: { team_code: 'asc' },
      include: {
        squad_members: {
          include: { player: true },
          orderBy: [{ price_cr: 'desc' }, { player: { player_name: 'asc' } }],
        },
      },
    });

    const combinedHeaders = [
      'team_code',
      'team_name',
      'player_id',
      'official_player_uuid',
      'player_name',
      'normalized_name',
      'player_role',
      'nationality',
      'is_overseas',
      'is_capped',
      'jersey_number',
      'membership_type',
      'official_status_label',
      'price_cr',
      'price_display',
      'shortlist_auction_id',
      'profile_url',
      'source_url',
      'scraped_at',
    ];

    const combinedRows: Array<Array<unknown>> = [];
    const summaryRows: Array<Array<unknown>> = [];

    for (const team of teams) {
      const teamRows: Array<Array<unknown>> = [];
      let retained = 0;
      let bought = 0;
      let traded = 0;
      let unknown = 0;
      let overseas = 0;

      for (const sm of team.squad_members) {
        if (sm.membership_type === 'RETAINED') retained++;
        else if (sm.membership_type === 'AUCTION_PURCHASED') bought++;
        else if (sm.membership_type === 'TRADED') traded++;
        else unknown++;
        if (sm.player.is_overseas) overseas++;

        const row = [
          team.team_code,
          team.team_name,
          sm.player.id,
          sm.player.official_player_uuid ?? '',
          sm.player.player_name,
          sm.player.normalized_name,
          sm.player.player_role ?? '',
          sm.player.nationality ?? '',
          sm.player.is_overseas === null ? '' : sm.player.is_overseas ? 'true' : 'false',
          sm.player.is_capped === null ? '' : sm.player.is_capped ? 'true' : 'false',
          sm.player.jersey_number ?? '',
          sm.membership_type,
          sm.official_status_label ?? '',
          sm.price_cr ? sm.price_cr.toString() : '',
          sm.price_display ?? '',
          sm.player.shortlist_auction_id ?? '',
          sm.player.profile_url ?? '',
          sm.source_url,
          sm.scraped_at.toISOString(),
        ];
        teamRows.push(row);
        combinedRows.push(row);
      }

      writeCsv(path.join(teamsDir, `${team.team_code}.csv`), combinedHeaders, teamRows);
      summaryRows.push([
        team.team_code,
        team.team_name,
        team.squad_members.length,
        team.official_total_players ?? '',
        retained,
        bought,
        team.official_players_bought ?? '',
        traded,
        unknown,
        overseas,
        team.official_overseas ?? '',
        team.purse_total_cr ? team.purse_total_cr.toString() : '',
        team.purse_spent_cr ? team.purse_spent_cr.toString() : '',
        team.purse_remaining_cr ? team.purse_remaining_cr.toString() : '',
        team.official_team_url,
        team.auction_team_url ?? '',
      ]);
    }

    const combinedPath = path.join(EXPORTS_DIR, 'combined_squad_players.csv');
    writeCsv(combinedPath, combinedHeaders, combinedRows);

    const summaryPath = path.join(EXPORTS_DIR, 'teams_summary.csv');
    writeCsv(
      summaryPath,
      [
        'team_code',
        'team_name',
        'extracted_total',
        'official_total',
        'retained_count',
        'auction_purchased_count',
        'official_players_bought',
        'traded_count',
        'unknown_count',
        'extracted_overseas',
        'official_overseas',
        'purse_total_cr',
        'purse_spent_cr',
        'purse_remaining_cr',
        'official_team_url',
        'auction_team_url',
      ],
      summaryRows
    );

    const auctionResults = await client.megaAuctionResult.findMany({
      include: { player: true, winning_team: true },
      orderBy: [{ auction_status: 'asc' }, { sold_price: 'desc' }, { player: { player_name: 'asc' } }],
    });

    const auctionHeaders = [
      'auction_year',
      'auction_status',
      'player_id',
      'official_player_uuid',
      'player_name',
      'normalized_name',
      'winning_team_code',
      'winning_team_name',
      'previous_team_code',
      'player_role',
      'nationality',
      'is_overseas',
      'is_capped',
      'base_price_cr',
      'base_price_display',
      'sold_price_cr',
      'sold_price_display',
      'rtm_used',
      'set_number',
      'lot_number',
      'shortlist_auction_id',
      'profile_url',
      'source_url',
      'scraped_at',
    ];

    const auctionRows = auctionResults.map((ar) => [
      ar.auction_year,
      ar.auction_status,
      ar.player.id,
      ar.player.official_player_uuid ?? '',
      ar.player.player_name,
      ar.player.normalized_name,
      ar.winning_team?.team_code ?? '',
      ar.winning_team?.team_name ?? '',
      ar.previous_team_code ?? '',
      ar.player.player_role ?? '',
      ar.player.nationality ?? '',
      ar.player.is_overseas === null ? '' : ar.player.is_overseas ? 'true' : 'false',
      ar.player.is_capped === null ? '' : ar.player.is_capped ? 'true' : 'false',
      ar.base_price ? ar.base_price.toString() : '',
      ar.base_price_display ?? '',
      ar.sold_price ? ar.sold_price.toString() : '',
      ar.sold_price_display ?? '',
      ar.rtm_used ? 'true' : 'false',
      ar.set_number ?? '',
      ar.lot_number ?? '',
      ar.player.shortlist_auction_id ?? '',
      ar.player.profile_url ?? '',
      ar.source_url,
      ar.scraped_at.toISOString(),
    ]);

    const auctionPath = path.join(EXPORTS_DIR, 'auction_results.csv');
    writeCsv(auctionPath, auctionHeaders, auctionRows);

    console.log(`[EXPORT] Wrote ${combinedRows.length} squad rows to ${combinedPath}`);
    console.log(`[EXPORT] Wrote ${teams.length} team CSV files to ${teamsDir}`);
    console.log(`[EXPORT] Wrote ${auctionRows.length} auction result rows to ${auctionPath}`);
    console.log(`[EXPORT] Wrote team summary to ${summaryPath}`);
  } finally {
    await disconnectMegaAuctionPrisma();
  }
}

main().catch((err) => {
  console.error(`[MEGA-2027 EXPORT ERROR] ${err.message}`);
  process.exit(1);
});
