import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { RoomManager } from '../room';
import { getPersistedResults } from '../db';
import { __setMockDbConnected } from '../../src/lib/db';
import {
  computeMiniAuctionEvaluation,
  validateMiniAuctionFinalSquad,
} from '../../src/shared/ipl-2027-mini-evaluation';
import {
  createLocalDevMiniAuctionConfig,
  createPendingMiniAuctionState,
  getMini2027PlayerById,
  initializeMiniAuctionState,
} from '../../src/shared/ipl-2027-mini-backend';
import {
  IPL_2027_MINI_FRANCHISES,
  IPL_2027_MINI_PLAYERS,
} from '../../src/shared/ipl-2027-mini-data';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';
import { OFFICIAL_IPL_FRANCHISES } from '../../src/shared/constants';
import {
  MiniAuctionRoomConfigInput,
  Participant,
  Player,
} from '../../src/shared/types';
import { SerializedRoomState } from '../db';

function createTrackingIo() {
  return {
    to: () => ({ emit: () => {} }),
    emit: () => {},
  } as any;
}

function getOfficialFranchise(id: string) {
  const f = OFFICIAL_IPL_FRANCHISES.find(x => x.id === id)!;
  return { id: f.id, name: f.name, short_code: f.short_code, color: f.color };
}

function buildTestConfig(allowPartial = true): MiniAuctionRoomConfigInput {
  const setups: NonNullable<MiniAuctionRoomConfigInput['franchiseSetups']> = {};
  for (const f of OFFICIAL_IPL_FRANCHISES) {
    setups[f.id] = {
      franchiseId: f.id,
      initialPurse: 120_00_00_000,
      retentionExpenditure: f.id === 'csk' ? 40_00_00_000 : f.id === 'mi' ? 50_00_00_000 : 0,
      remainingPurse: f.id === 'csk' ? 80_00_00_000 : f.id === 'mi' ? 70_00_00_000 : 120_00_00_000,
      retainedPlayers:
        f.id === 'csk'
          ? [
              {
                playerId: 'ret-csk-1',
                fullName: 'Ruturaj Gaikwad (Retained)',
                country: 'India',
                role: 'Batter',
                retentionPriceInr: 18_00_00_000,
              },
              {
                playerId: 'ret-csk-2',
                fullName: 'Matheesha Pathirana (Retained)',
                country: 'Sri Lanka',
                role: 'Bowler',
                retentionPriceInr: 13_00_00_000,
                isOverseas: true,
              },
            ]
          : f.id === 'mi'
            ? [
                {
                  playerId: 'ret-mi-1',
                  fullName: 'Jasprit Bumrah (Retained)',
                  country: 'India',
                  role: 'Bowler',
                  retentionPriceInr: 18_00_00_000,
                },
              ]
            : [],
    };
  }

  return {
    configOrigin: 'TEST_ONLY',
    allowTestPartialLobby: allowPartial,
    rules: {
      configOrigin: 'TEST_ONLY',
      maxSquadSize: 25,
      minSquadSize: 2,
      maxOverseasInSquad: 8,
      maxOverseasInPlayingXI: 4,
      minBidIncrementsInr: [25_00_000, 50_00_000],
      minReservePerSlotInr: null,
    },
    franchiseSetups: setups,
  };
}

const cleanups: { rm: RoomManager; codes: string[] }[] = [];

beforeAll(() => {
  __setMockDbConnected(false);
});

afterAll(() => {
  __setMockDbConnected(null);
});

afterEach(() => {
  while (cleanups.length > 0) {
    const c = cleanups.pop()!;
    for (const code of c.codes) {
      c.rm.removeRoom(code);
    }
  }
});

describe('Phase 6: IPL 2027 Mini Auction Final Evaluation & Results', () => {
  it('1. Lists all 10 official franchises (including empty franchises) with exact manager & squad separation', () => {
    const evalPending = computeMiniAuctionEvaluation({
      roomCode: 'EVA001',
      roomName: 'Pending Mini',
      participants: [
        {
          id: 'mgr-csk',
          room_code: 'EVA001',
          display_name: 'CSK Manager',
          is_host: true,
          is_connected: true,
          is_spectator: false,
          role: 'host',
          last_active: Date.now(),
          franchise: getOfficialFranchise('csk'),
          purse_remaining: 0,
          squad: [],
          has_withdrawn_current: false,
          amount_spent: 0,
          avg_purchase_price: 0,
          spent_by_role: { BAT: 0, BOWL: 0, AR: 0, WK: 0 },
          role_counts: { BAT: 0, BOWL: 0, AR: 0, WK: 0, overseas: 0 },
          squad_shortages: [],
          squad_excesses: [],
        },
      ],
      miniState: createPendingMiniAuctionState(),
    });

    expect(evalPending.franchises).toHaveLength(10);
    expect(evalPending.franchises.map(f => f.shortCode)).toEqual(
      IPL_2027_MINI_FRANCHISES.map(f => f.shortCode)
    );

    const csk = evalPending.franchises.find(f => f.franchiseId === 'csk')!;
    expect(csk.managerName).toBe('CSK Manager');
    expect(csk.hasActiveManager).toBe(true);
    expect(csk.initialPurseInr).toBeNull();
    expect(csk.retentionExpenditureInr).toBeNull();
    expect(csk.remainingPurseInr).toBeNull();
    expect(csk.totalExpenditureInr).toBeNull();
    expect(csk.complianceStatus).toBe('PENDING_OFFICIAL_VERIFICATION');

    // Empty unassigned franchises still appear cleanly
    const lsg = evalPending.franchises.find(f => f.franchiseId === 'lsg')!;
    expect(lsg.managerName).toBeNull();
    expect(lsg.totalSquadSize).toBe(0);
    expect(lsg.auctionExpenditureInr).toBe(0);
    expect(lsg.initialPurseInr).toBeNull();
  });

  it('includes official retained players, salaries, trade status, and purse in final evaluation', () => {
    const state = initializeMiniAuctionState(createLocalDevMiniAuctionConfig()).state!;
    const evaluation = computeMiniAuctionEvaluation({
      roomCode: 'RET-EVAL',
      participants: [],
      miniState: state,
    });
    const srh = evaluation.franchises.find(franchise => franchise.shortCode === 'SRH')!;
    const csk = evaluation.franchises.find(franchise => franchise.shortCode === 'CSK')!;

    expect(evaluation.totalRetainedPlayers).toBe(184);
    expect(srh.retainedCount).toBe(18);
    expect(srh.retainedPlayers.map(player => player.fullName)).toContain('Abhishek Sharma');
    expect(srh.retainedPlayers.find(player => player.fullName === 'Heinrich Klaasen')?.retentionPriceInr)
      .toBe(23_00_00_000);
    expect(srh.retainedPlayers.find(player => player.fullName === 'T. Natarajan')?.retentionCategory)
      .toBe('TRADED_IN');
    expect(srh.remainingPurseInr).toBe(40_15_00_000);
    expect(csk.retentionAdjustmentInr).toBe(2_00_00_000);
  });

  it('2. Calculates integer INR purse accounting accurately and separates retention vs auction expenditure', () => {
    const cfg = buildTestConfig();
    const miniState = initializeMiniAuctionState(cfg).state!;

    const indianRaw = IPL_2027_MINI_PLAYERS.find(p => p.country === 'India' && p.specialism === 'BATTER')!;
    const overseasRaw = IPL_2027_MINI_PLAYERS.find(p => p.country !== 'India' && p.specialism === 'ALL-ROUNDER')!;
    const pIndian = getMini2027PlayerById(indianRaw.id)!;
    const pOverseas = getMini2027PlayerById(overseasRaw.id)!;

    // Manually record two purchases in miniState for CSK
    const price1 = 5_25_00_000;
    const price2 = 3_75_00_000;
    miniState.franchises['csk'].auctionPurchases.push(
      { player_id: pIndian.id, player: pIndian, bought_for: price1, purchase_price: price1, timestamp: 1000, is_retained: false },
      { player_id: pOverseas.id, player: pOverseas, bought_for: price2, purchase_price: price2, timestamp: 2000, is_retained: false }
    );
    miniState.franchises['csk'].auctionExpenditure = price1 + price2;
    miniState.franchises['csk'].remainingPurse = 80_00_00_000 - (price1 + price2);
    miniState.franchises['csk'].totalExpenditure = 40_00_00_000 + price1 + price2;
    miniState.franchises['csk'].availableSquadSlots = 25 - 4;
    miniState.soldPlayerIds.push(pIndian.id, pOverseas.id);

    const evaluation = computeMiniAuctionEvaluation({
      roomCode: 'EVA002',
      participants: [],
      miniState,
      allCompletedBids: [
        { player_id: pIndian.id, player: pIndian, bids_count: 4, final_price: price1, winner_id: 'u1', round_number: 1, sequence_number: 1 },
        { player_id: pOverseas.id, player: pOverseas, bids_count: 3, final_price: price2, winner_id: 'u1', round_number: 1, sequence_number: 2 },
      ],
      startedAt: 10_000,
      completedAt: 190_000,
    });

    const csk = evaluation.franchises.find(f => f.franchiseId === 'csk')!;
    expect(csk.initialPurseInr).toBe(120_00_00_000);
    expect(csk.retentionExpenditureInr).toBe(40_00_00_000);
    expect(csk.auctionExpenditureInr).toBe(9_00_00_000);
    expect(csk.totalExpenditureInr).toBe(49_00_00_000);
    expect(csk.remainingPurseInr).toBe(71_00_00_000);
    expect(csk.availableSquadSlots).toBe(21);
    expect(evaluation.totalAuctionExpenditureInr).toBe(9_00_00_000);
    expect(evaluation.totalRetainedPlayers).toBe(3); // 2 CSK + 1 MI
    expect(evaluation.totalPlayersSold).toBe(2);
    expect(evaluation.durationMs).toBe(180_000);

    // Retained players must NOT be in auctionHistory
    expect(evaluation.auctionHistory.some(h => h.playerId.startsWith('ret-'))).toBe(false);
    expect(evaluation.auctionHistory).toHaveLength(2);
  });

  it('3. Computes exact player composition and safely handles missing metadata', () => {
    const unknownPlayer: Player = {
      id: 'mini-unknown-1',
      name: 'Mystery Trial Player',
      player_name: 'Mystery Trial Player',
      role: 'MysteryRole' as any,
      country: 'Unknown',
      nationality: 'Unknown',
      home_state: 'Unknown',
      batting_style: '—',
      bowling_style: '—',
      base_price: 20_00_000,
      capped: false,
      tier: 'C',
      initials: 'MT',
      category: 'Emerging Talent',
      image_url: '',
      stats_2026: {} as any,
      player_points: 0,
    };

    const miniState = initializeMiniAuctionState(buildTestConfig()).state!;
    miniState.franchises['mi'].auctionPurchases.push({
      player_id: unknownPlayer.id,
      player: unknownPlayer,
      bought_for: 20_00_000,
      purchase_price: 20_00_000,
      timestamp: 1000,
      is_retained: false,
    });
    miniState.franchises['mi'].auctionExpenditure = 20_00_000;
    miniState.franchises['mi'].remainingPurse = 70_00_00_000 - 20_00_000;
    miniState.franchises['mi'].availableSquadSlots = 23;

    const ev = computeMiniAuctionEvaluation({
      roomCode: 'EVA003',
      participants: [],
      miniState,
    });

    const csk = ev.franchises.find(f => f.franchiseId === 'csk')!;
    expect(csk.composition.retainedCount).toBe(2);
    expect(csk.composition.purchasedCount).toBe(0);
    expect(csk.composition.indianPlayers + csk.composition.overseasPlayers).toBe(csk.totalSquadSize);
    expect(csk.composition.batters).toBe(1);
    expect(csk.composition.bowlers).toBe(1);
    expect(csk.composition.countsConsistent).toBe(true);

    // Unknown player metadata is counted as unknown without misclassifying as India or Batter
    const mi = ev.franchises.find(f => f.franchiseId === 'mi')!;
    expect(mi.composition.indianPlayers).toBe(1); // Jasprit Bumrah
    expect(mi.composition.unknownCountryPlayers).toBe(1);
    expect(mi.composition.unknownRolePlayers).toBe(1);
    expect(mi.composition.countsConsistent).toBe(false);
  });

  it('4. Validates VALID, INVALID, and PENDING_OFFICIAL_VERIFICATION compliance statuses accurately', () => {
    const sampleRetained = [
      {
        playerId: 'r1',
        fullName: 'Indian Retained',
        country: 'India',
        specialism: 'Batter',
        isOverseas: false,
        retentionPriceInr: 10_00_00_000,
        retentionStatus: 'VERIFIED_RETAINED' as const,
        player: getMini2027PlayerById('mini2027-001')!,
      },
    ];
    const samplePurchase = [
      {
        playerId: 'mini2027-002',
        fullName: 'Overseas Buy',
        country: 'Australia',
        specialism: 'Bowler',
        isOverseas: true,
        basePriceInr: 2_00_00_000,
        finalPriceInr: 5_00_00_000,
        auctionSet: 'FA1',
        auctionSetNumber: 2,
        auctionListNumber: 2,
        purchaseStatus: 'SOLD' as const,
        bidsCount: 2,
        roundNumber: 1,
        player: getMini2027PlayerById('mini2027-002')!,
      },
    ];

    // Case A: VERIFIED_OFFICIAL with valid bounds & reconciling purse -> VALID
    const validRes = validateMiniAuctionFinalSquad({
      franchiseId: 'csk',
      franchiseName: 'Chennai Super Kings',
      shortCode: 'CSK',
      configOrigin: 'VERIFIED_OFFICIAL',
      rules: {
        configOrigin: 'VERIFIED_OFFICIAL',
        maxSquadSize: 25,
        minSquadSize: 2,
        maxOverseasInSquad: 8,
        maxOverseasInPlayingXI: 4,
        minBidIncrementsInr: null,
        minReservePerSlotInr: null,
      },
      initialPurseInr: 100_00_00_000,
      retentionExpenditureInr: 10_00_00_000,
      auctionExpenditureInr: 5_00_00_000,
      remainingPurseInr: 85_00_00_000,
      reportedRemainingPurseInr: 85_00_00_000,
      reportedAvailableSlots: 23,
      retainedPlayers: sampleRetained,
      auctionPurchases: samplePurchase,
      composition: {
        totalPlayers: 2,
        indianPlayers: 1,
        overseasPlayers: 1,
        unknownCountryPlayers: 0,
        batters: 1,
        bowlers: 1,
        allRounders: 0,
        wicketkeepers: 0,
        unknownRolePlayers: 0,
        retainedCount: 1,
        purchasedCount: 1,
        countsConsistent: true,
      },
    });
    expect(validRes.status).toBe('VALID');
    expect(validRes.errors).toHaveLength(0);

    // Case B: PENDING_OFFICIAL -> PENDING_OFFICIAL_VERIFICATION
    const pendingRes = validateMiniAuctionFinalSquad({
      franchiseId: 'csk',
      franchiseName: 'Chennai Super Kings',
      shortCode: 'CSK',
      configOrigin: 'PENDING_OFFICIAL',
      rules: null,
      initialPurseInr: null,
      retentionExpenditureInr: null,
      auctionExpenditureInr: 5_00_00_000,
      remainingPurseInr: null,
      retainedPlayers: [],
      auctionPurchases: samplePurchase,
      composition: {
        totalPlayers: 1,
        indianPlayers: 0,
        overseasPlayers: 1,
        unknownCountryPlayers: 0,
        batters: 0,
        bowlers: 1,
        allRounders: 0,
        wicketkeepers: 0,
        unknownRolePlayers: 0,
        retainedCount: 0,
        purchasedCount: 1,
        countsConsistent: true,
      },
    });
    expect(pendingRes.status).toBe('PENDING_OFFICIAL_VERIFICATION');
    expect(pendingRes.pendingRules.length).toBeGreaterThan(0);

    // Case C: Invalid purse overspend, overseas excess, and duplicate player -> INVALID
    const invalidRes = validateMiniAuctionFinalSquad({
      franchiseId: 'csk',
      franchiseName: 'Chennai Super Kings',
      shortCode: 'CSK',
      configOrigin: 'VERIFIED_OFFICIAL',
      rules: {
        configOrigin: 'VERIFIED_OFFICIAL',
        maxSquadSize: 25,
        minSquadSize: 1,
        maxOverseasInSquad: 0,
        maxOverseasInPlayingXI: 0,
        minBidIncrementsInr: null,
        minReservePerSlotInr: null,
      },
      initialPurseInr: 10_00_00_000,
      retentionExpenditureInr: 8_00_00_000,
      auctionExpenditureInr: 5_00_00_000, // overspent!
      remainingPurseInr: -3_00_00_000,
      retainedPlayers: sampleRetained,
      auctionPurchases: samplePurchase,
      composition: {
        totalPlayers: 2,
        indianPlayers: 1,
        overseasPlayers: 1,
        unknownCountryPlayers: 0,
        batters: 1,
        bowlers: 1,
        allRounders: 0,
        wicketkeepers: 0,
        unknownRolePlayers: 0,
        retainedCount: 1,
        purchasedCount: 1,
        countsConsistent: true,
      },
      duplicateCrossFranchisePlayerIds: new Set(['mini2027-002']),
    });
    expect(invalidRes.status).toBe('INVALID');
    expect(invalidRes.errors.some(e => e.includes('overspent'))).toBe(true);
    expect(invalidRes.errors.some(e => e.includes('overseas'))).toBe(true);
    expect(invalidRes.errors.some(e => e.includes('duplicated'))).toBe(true);
  });

  it('5. Tracks Round 1 sold, Round 2 re-auctioned, unsold exclusion, and survives snapshot/persistence recovery', async () => {
    const rm = new RoomManager(createTrackingIo());
    const rmRestored = new RoomManager(createTrackingIo());
    cleanups.push({ rm, codes: ['MNEV01'] });
    cleanups.push({ rm: rmRestored, codes: ['MNEV01', 'LEGMEGA', 'LEGPKL'] });

    const cfg = buildTestConfig(true);
    const room = rm.createRoom('MNEV01', 'Mini Eval Arena', 'u1', 'CSK Host', 'IPL', 'IPL_2027_MINI', cfg);
    rm.pickFranchise('MNEV01', 'u1', getOfficialFranchise('csk'));
    rm.joinRoom('MNEV01', 'u2', 'MI Guest', 's2', false);
    rm.pickFranchise('MNEV01', 'u2', getOfficialFranchise('mi'));
    expect(rm.startAuction('MNEV01', 'u1')).toBe(true);

    // Narrow Round 1 pool to 3 players: #1 sold in R1, #2 unsold in R1 then sold in R2, #3 stays final unsold
    const p1 = room.pool[0];
    const p2 = room.pool[1];
    const p3 = room.pool[2];
    room.pool = [p1, p2, p3];

    // #1 Sold to CSK in R1
    rm.nextPlayer(room);
    room.auction_state.phase = 'bidding';
    room.auction_state.timer_ends_at = Date.now() + 10_000;
    expect(rm.placeBid('MNEV01', 'u1', 0, false)).toBe(true);
    (rm as any).handleTimerExpired(room);

    // #2 Unsold in R1
    rm.nextPlayer(room);
    room.auction_state.phase = 'bidding';
    (rm as any).handleTimerExpired(room);

    // #3 Unsold in R1
    rm.nextPlayer(room);
    room.auction_state.phase = 'bidding';
    (rm as any).handleTimerExpired(room);

    // Transition into Round 2 Selection -> confirm both franchises -> start Round 2 Accelerated Auction
    rm.nextPlayer(room);
    expect(room.auction_state.round_number).toBe(2);
    expect(room.stage).toBe('round2_selection');
    expect((await rm.confirmRound2Selection('MNEV01', 'u1', [p2.id, p3.id])).success).toBe(true);
    expect((await rm.confirmRound2Selection('MNEV01', 'u2', [])).success).toBe(true);
    expect(rm.startRound2AcceleratedAuction('MNEV01', 'u1', 'auction_list').success).toBe(true);
    expect(room.stage).toBe('unsold_auction');

    // #2 Sold to MI in Round 2 (must leave unsoldPlayers!)
    rm.nextPlayer(room);
    expect(room.auction_state.current_player?.id).toBe(p2.id);
    room.auction_state.phase = 'bidding';
    room.auction_state.timer_ends_at = Date.now() + 10_000;
    expect(rm.placeBid('MNEV01', 'u2', 0, false)).toBe(true);
    (rm as any).handleTimerExpired(room);

    // #3 Remains unsold in Round 2
    rm.nextPlayer(room);
    room.auction_state.phase = 'bidding';
    (rm as any).handleTimerExpired(room);

    // Complete auction -> compute evaluation & persist snapshot
    rm.completeAuction(room);
    const evalLive = room.results!.mini_evaluation!;
    expect(evalLive.totalPlayersSold).toBe(2);
    expect(evalLive.totalPlayersUnsold).toBe(1);
    expect(evalLive.unsoldPlayers.map(u => u.playerId)).toEqual([p3.id]);
    expect(evalLive.unsoldPlayers.some(u => u.playerId === p2.id)).toBe(false);
    expect(evalLive.auctionHistory.filter(h => h.status === 'SOLD')).toHaveLength(2);
    expect(evalLive.auctionHistory.find(h => h.playerId === p2.id)?.roundNumber).toBe(2);

    await rm.saveRoomSnapshot('MNEV01', 'final_eval');
    const restored = await rmRestored.restoreRoomFromSnapshot('MNEV01');
    expect(restored?.results?.mini_evaluation).toBeDefined();
    expect(restored!.results!.mini_evaluation!.totalPlayersSold).toBe(2);
    expect(restored!.results!.mini_evaluation!.totalPlayersUnsold).toBe(1);
    expect(restored!.results!.mini_evaluation!.auctionHistory).toHaveLength(evalLive.auctionHistory.length);

    // Permalink / persisted results reconstruction also produces full mini_evaluation
    const persisted = await getPersistedResults('MNEV01');
    expect(persisted?.mini_evaluation?.roomCode).toBe('MNEV01');
    expect(persisted?.mini_evaluation?.franchises).toHaveLength(10);

    // Legacy Mega & PKL snapshots remain completely unaffected (no mini_evaluation)
    const legacyMega: SerializedRoomState = {
      room_code: 'LEGMEGA',
      name: 'Legacy Mega',
      host_session_id: 'h1',
      host_disconnect_time: null,
      settings: {
        squad_size: 18,
        purse: 100_00_00_000,
        timer_seconds: 15,
        order_type: 'role',
        accelerated_round: true,
        selected_player_ids: ALL_PLAYERS.map(p => p.id),
        sport_type: 'IPL',
      },
      participants: [],
      auction_state: {
        room_code: 'LEGMEGA',
        phase: 'completed',
        stage: 'championship_recap',
        round_number: 2,
        current_player_index: 0,
        current_player: null,
        current_bid: 0,
        current_bidder_id: null,
        timer_seconds: 15,
        timer_ends_at: 0,
        server_time: Date.now(),
        bids: [],
        withdrawn_participant_ids: [],
        total_pool_count: 274,
        remaining_pool_count: 0,
        sold_count: 0,
        unsold_count: 0,
        is_paused: false,
      },
      pool: [],
      unsold_pool: [],
      all_completed_bids: [],
      results: null,
      stage: 'championship_recap',
      pending_trades: [],
      completed_trades: [],
      playing_xi_submissions: [],
      commentary_events: [],
      schema_version: 1,
      saved_at: Date.now(),
    };
    const restMega = await rmRestored.restoreRoomFromSnapshot(legacyMega);
    expect(restMega?.settings.auction_format).toBe('IPL_MEGA');
    expect(restMega?.results?.mini_evaluation).toBeUndefined();

    const legacyPkl: SerializedRoomState = {
      ...legacyMega,
      room_code: 'LEGPKL',
      settings: {
        ...legacyMega.settings,
        sport_type: 'PKL',
        squad_size: 14,
        purse: 5_00_00_000,
        selected_player_ids: ALL_PKL_PLAYERS.map(p => p.id),
      },
    };
    const restPkl = await rmRestored.restoreRoomFromSnapshot(legacyPkl);
    expect(restPkl?.settings.auction_format).toBe('PKL');
    expect(restPkl?.results?.mini_evaluation).toBeUndefined();
  });
});
