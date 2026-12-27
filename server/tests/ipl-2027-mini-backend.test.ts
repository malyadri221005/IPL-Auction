import { describe, it, expect, afterEach, vi } from 'vitest';
import { RoomManager } from '../room';

const { inMemorySnapshots } = vi.hoisted(() => ({
  inMemorySnapshots: new Map<string, any>(),
}));

vi.mock('../db', async () => {
  const actual = await vi.importActual<typeof import('../db')>('../db');
  return {
    ...actual,
    persistRoomSnapshot: vi.fn(async (stateData: any) => {
      inMemorySnapshots.set(stateData.room_code.toUpperCase(), JSON.parse(JSON.stringify(stateData)));
      return true;
    }),
    loadLatestRoomSnapshot: vi.fn(async (roomCode: string) => {
      const stored = inMemorySnapshots.get(roomCode.toUpperCase());
      return stored ? JSON.parse(JSON.stringify(stored)) : null;
    }),
    recordBidEvent: vi.fn(async () => true),
    persistResults: vi.fn(async () => true),
  };
});
import {
  buildMiniAuctionPool,
  createLocalDevMiniAuctionConfig,
  createPendingMiniAuctionState,
  getMini2027PlayerById,
  initializeMiniAuctionState,
  isValidMiniAuctionFranchise,
  processMiniAuctionSale,
  processMiniAuctionUnsold,
  resolveRoomAuctionFormat,
  restoreMiniAuctionState,
  validateMiniAuctionBid,
  validateMiniAuctionConfiguration,
} from '../../src/shared/ipl-2027-mini-backend';
import {
  IPL_2027_MINI_CONFIG_TEMPLATE,
  IPL_2027_MINI_FRANCHISES,
  IPL_2027_MINI_PLAYERS,
} from '../../src/shared/ipl-2027-mini-data';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';
import { OFFICIAL_IPL_FRANCHISES } from '../../src/shared/constants';
import { validateBid } from '../../src/shared/validation';
import { calculateManagerScore } from '../../src/shared/scoring';
import {
  AuctionState,
  MiniAuctionRoomConfigInput,
  Participant,
  Player,
  RoomSettings,
} from '../../src/shared/types';
import { SerializedRoomState } from '../db';

interface EmittedEvent {
  target: string;
  event: string;
  payload: any;
}

function createTrackingIo() {
  const events: EmittedEvent[] = [];
  const io: any = {
    to: (target: string) => ({
      emit: (event: string, payload: any) => {
        events.push({ target, event, payload });
      },
    }),
    emit: (event: string, payload: any) => {
      events.push({ target: '*', event, payload });
    },
  };
  return { io, events };
}

function createTestOnlyMiniConfig(
  overrides?: Partial<MiniAuctionRoomConfigInput>
): MiniAuctionRoomConfigInput {
  const csk = IPL_2027_MINI_FRANCHISES.find(f => f.franchiseId === 'csk')!;
  const mi = IPL_2027_MINI_FRANCHISES.find(f => f.franchiseId === 'mi')!;
  const rcb = IPL_2027_MINI_FRANCHISES.find(f => f.franchiseId === 'rcb')!;

  const base: MiniAuctionRoomConfigInput = {
    configOrigin: 'TEST_ONLY',
    allowTestPartialLobby: true,
    rules: {
      configOrigin: 'TEST_ONLY',
      maxSquadSize: 25,
      minSquadSize: 18,
      maxOverseasInSquad: 8,
      maxOverseasInPlayingXI: 4,
      minBidIncrementsInr: [25_00_000, 50_00_000, 1_00_00_000],
      minReservePerSlotInr: null,
    },
    franchiseSetups: {
      [csk.franchiseId]: {
        franchiseId: csk.franchiseId,
        initialPurse: 120_00_00_000,
        retentionExpenditure: 65_00_00_000,
        remainingPurse: 55_00_00_000,
        retainedPlayers: [
          {
            playerId: 'ret-csk-01',
            fullName: 'Ruturaj Gaikwad (Test Retention)',
            country: 'India',
            role: 'Batter',
            retentionPriceInr: 18_00_00_000,
          },
          {
            playerId: 'ret-csk-02',
            fullName: 'Matheesha Pathirana (Test Retention)',
            country: 'Sri Lanka',
            role: 'Bowler',
            retentionPriceInr: 13_00_00_000,
            isOverseas: true,
          },
        ],
      },
      [mi.franchiseId]: {
        franchiseId: mi.franchiseId,
        initialPurse: 120_00_00_000,
        retentionExpenditure: 75_00_00_000,
        remainingPurse: 45_00_00_000,
        retainedPlayers: [
          {
            playerId: 'ret-mi-01',
            fullName: 'Jasprit Bumrah (Test Retention)',
            country: 'India',
            role: 'Bowler',
            retentionPriceInr: 18_00_00_000,
          },
        ],
      },
      [rcb.franchiseId]: {
        franchiseId: rcb.franchiseId,
        initialPurse: 120_00_00_000,
        retentionExpenditure: 40_00_00_000,
        remainingPurse: 80_00_00_000,
        retainedPlayers: [],
      },
    },
  };

  return { ...base, ...overrides };
}

function getOfficialFranchiseIdentity(id: string) {
  const f = OFFICIAL_IPL_FRANCHISES.find(item => item.id === id)!;
  return { id: f.id, name: f.name, short_code: f.short_code, color: f.color };
}

const managersToClean: { rm: RoomManager; codes: string[] }[] = [];

afterEach(() => {
  while (managersToClean.length > 0) {
    const entry = managersToClean.pop()!;
    for (const code of entry.codes) {
      entry.rm.removeRoom(code);
    }
  }
});

describe('Phase 4: IPL 2027 Mini Auction Backend Implementation', () => {
  it('1. Resolves auction formats strictly without relying on player IDs or names', () => {
    expect(
      resolveRoomAuctionFormat({
        roomSportType: 'IPL',
        settingsSportType: 'IPL',
        settingsAuctionFormat: 'IPL_2027_MINI',
        roomCode: 'MINI01',
      })
    ).toBe('IPL_2027_MINI');

    // Legacy IPL room/snapshot with no explicit auction_format defaults to IPL_MEGA
    expect(
      resolveRoomAuctionFormat({
        roomSportType: 'IPL',
        settingsSportType: 'IPL',
        settingsAuctionFormat: undefined,
        roomCode: 'MGA001',
      })
    ).toBe('IPL_MEGA');

    // Legacy PKL room/snapshot remains PKL
    expect(
      resolveRoomAuctionFormat({
        roomSportType: 'PKL',
        settingsSportType: 'PKL',
        settingsAuctionFormat: undefined,
        roomCode: 'KPL001',
      })
    ).toBe('PKL');

    expect(
      resolveRoomAuctionFormat({
        legacySport: 'pkl',
        roomCode: 'OLD001',
      })
    ).toBe('PKL');

    // Even a room code starting with K resolves explicitly as IPL_2027_MINI when requested
    expect(
      resolveRoomAuctionFormat({
        roomSportType: 'IPL',
        settingsAuctionFormat: 'IPL_2027_MINI',
        roomCode: 'K2027M',
      })
    ).toBe('IPL_2027_MINI');
  });

  it('2. Maintains 10 official franchises and rejects PENDING_OFFICIAL or production TEST_ONLY configs', () => {
    const pending = createPendingMiniAuctionState();
    expect(pending.configOrigin).toBe('PENDING_OFFICIAL');
    expect(Object.keys(pending.franchises)).toHaveLength(10);
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.maxSquadSize.status).toBe('VERIFIED');
    expect(IPL_2027_MINI_FRANCHISES[0].retentionDataStatus).toBe('VERIFIED');

    for (const f of IPL_2027_MINI_FRANCHISES) {
      expect(isValidMiniAuctionFranchise(f.franchiseId)).toBe(true);
      expect(isValidMiniAuctionFranchise(f.shortCode)).toBe(true);
      expect(pending.franchises[f.franchiseId].remainingPurse).toBeNull();
      expect(pending.franchises[f.franchiseId].availableSquadSlots).toBeNull();
      expect(pending.franchises[f.franchiseId].retainedPlayers).toHaveLength(0);
      expect(f.retainedPlayers.length).toBeGreaterThan(0);
      expect(f.initialPurse).toBe(130_00_00_000);
    }
    expect(isValidMiniAuctionFranchise('custom_host')).toBe(false);

    // Incomplete / pending configuration must fail validation
    const pendingCheck = validateMiniAuctionConfiguration(pending, ['csk', 'mi']);
    expect(pendingCheck.valid).toBe(false);
    expect(pendingCheck.missingFields.length).toBeGreaterThan(0);

    // TEST_ONLY config must be rejected when NODE_ENV === 'production'
    const testConfig = createTestOnlyMiniConfig();
    const originalEnv = process.env.NODE_ENV;
    (process.env as any).NODE_ENV = 'production';
    try {
      const prodCheck = validateMiniAuctionConfiguration(testConfig, ['csk', 'mi']);
      expect(prodCheck.valid).toBe(false);
      expect(prodCheck.errors.some(e => e.toLowerCase().includes('production'))).toBe(true);
    } finally {
      (process.env as any).NODE_ENV = originalEnv;
    }
  });

  it('initializes all ten franchises from independent official retention accounting', () => {
    const initialized = initializeMiniAuctionState(createLocalDevMiniAuctionConfig());
    expect(initialized.success).toBe(true);
    const state = initialized.state!;
    const configuredPurseByCode = new Map(
      IPL_2027_MINI_FRANCHISES.map(franchise => [franchise.shortCode, franchise.remainingPurse])
    );

    expect(Object.keys(state.franchises)).toHaveLength(10);
    for (const franchise of Object.values(state.franchises)) {
      expect(franchise.remainingPurse).toBe(configuredPurseByCode.get(franchise.shortCode));
      expect(franchise.retainedPlayers.length).toBeGreaterThan(0);
      expect(franchise.retentionExpenditure).toBe(
        franchise.retainedPlayers.reduce((sum, player) => sum + (player.retention_price || 0), 0) +
          (franchise.retentionAdjustmentInr || 0)
      );
      expect(franchise.initialPurse! - franchise.retentionExpenditure!).toBe(franchise.remainingPurse);
      expect(franchise.occupiedSquadSlots).toBe(franchise.retainedPlayers.length);
      expect(franchise.availableSquadSlots).toBe(25 - franchise.retainedPlayers.length);
    }

    expect(state.franchises.srh.remainingPurse).toBe(40_15_00_000);
    expect(state.franchises.srh.retainedPlayers.map(player => player.player.name)).toContain('Abhishek Sharma');
    expect(state.franchises.srh.retainedPlayers.map(player => player.player.name)).toContain('Heinrich Klaasen');
  });

  it('3. Initializes retained players without inferring ipl2026Team and separates retention vs auction expenditure', () => {
    const testConfig = createTestOnlyMiniConfig();
    const initRes = initializeMiniAuctionState(testConfig);
    expect(initRes.success).toBe(true);
    const state = initRes.state!;

    // CSK retained 2 players (1 Indian, 1 Overseas) for 65 Cr; 55 Cr remaining purse
    const csk = state.franchises['csk'];
    expect(csk.initialPurse).toBe(120_00_00_000);
    expect(csk.retentionExpenditure).toBe(65_00_00_000);
    expect(csk.remainingPurse).toBe(55_00_00_000);
    expect(csk.auctionExpenditure).toBe(0);
    expect(csk.totalExpenditure).toBe(65_00_00_000);
    expect(csk.occupiedSquadSlots).toBe(2);
    expect(csk.availableSquadSlots).toBe(23);
    expect(csk.indianPlayerCount).toBe(1);
    expect(csk.overseasPlayerCount).toBe(1);
    expect(csk.availableOverseasSlots).toBe(7);

    // Retained players are marked is_retained=true and NOT counted as auction spend
    expect(csk.retainedPlayers.every(r => r.is_retained === true && r.bought_for === 0)).toBe(true);

    // Team unconfigured in partial TEST_ONLY map remains PENDING_OFFICIAL with null purse
    expect(state.franchises['gt'].configStatus).toBe('PENDING_OFFICIAL');
    expect(state.franchises['gt'].remainingPurse).toBeNull();

    // Duplicate retained player across franchises is rejected
    const dupConfig = createTestOnlyMiniConfig();
    dupConfig.franchiseSetups!['mi'].retainedPlayers.push({
      playerId: 'ret-csk-01',
      fullName: 'Ruturaj Gaikwad (Test Retention)',
      country: 'India',
      role: 'Batter',
      retentionPriceInr: 18_00_00_000,
    });
    const dupRes = initializeMiniAuctionState(dupConfig);
    expect(dupRes.success).toBe(false);
    expect(dupRes.errors?.some(e => e.toLowerCase().includes('duplicate'))).toBe(true);
  });

  it('4. Integrates 282 Mini Auction players, excludes retained players, and leaves Mega (274) and PKL (235) untouched', () => {
    expect(ALL_PLAYERS).toHaveLength(274);
    expect(ALL_PKL_PLAYERS).toHaveLength(235);
    expect(IPL_2027_MINI_PLAYERS).toHaveLength(282);

    const pendingPool = buildMiniAuctionPool(createPendingMiniAuctionState());
    expect(pendingPool).toHaveLength(282);
    expect(pendingPool[0].id).toBe('mini2027-001');
    expect(pendingPool[281].id).toBe('mini2027-282');

    // Exclude two players listed in IPL_2027_MINI_PLAYERS via verified test retention
    const p1 = IPL_2027_MINI_PLAYERS[0];
    const p2 = IPL_2027_MINI_PLAYERS[10];
    const cfg = createTestOnlyMiniConfig();
    cfg.franchiseSetups!['csk'].retainedPlayers.push({
      playerId: p1.id,
      fullName: p1.fullName,
      country: p1.country,
      role: 'Batter',
      retentionPriceInr: 5_00_00_000,
    });
    cfg.franchiseSetups!['mi'].retainedPlayers.push({
      playerId: p2.id,
      fullName: p2.fullName,
      country: p2.country,
      role: 'Bowler',
      retentionPriceInr: 4_00_00_000,
    });
    const state = initializeMiniAuctionState(cfg).state!;
    const filteredPool = buildMiniAuctionPool(state);
    expect(filteredPool).toHaveLength(280);
    expect(filteredPool.some(p => p.id === p1.id)).toBe(false);
    expect(filteredPool.some(p => p.id === p2.id)).toBe(false);
  });

  it('5. Enforces franchise-only selection, prevents duplicates, and preserves Mega/PKL custom names', () => {
    const { io, events } = createTrackingIo();
    const rm = new RoomManager(io);
    managersToClean.push({ rm, codes: ['MINI10', 'MEGA10'] });

    const miniRoom = rm.createRoom('MINI10', 'Mini Room', 'host-1', 'Host', 'IPL', 'IPL_2027_MINI');
    expect(miniRoom.settings.auction_format).toBe('IPL_2027_MINI');
    expect(miniRoom.settings.selected_player_ids).toHaveLength(282);

    // Custom team creation rejected in Mini Auction
    const customRes = rm.setTeamName('MINI10', 'host-1', 'My Custom XI');
    expect(customRes.success).toBe(false);

    // Invalid / custom franchise rejected in Mini Auction
    expect(
      rm.pickFranchise('MINI10', 'host-1', { id: 'custom_1', name: 'Fake', short_code: 'FAK', color: '#111111' })
    ).toBe(false);

    // Host picks CSK; second manager cannot pick CSK (duplicate rejected)
    expect(rm.pickFranchise('MINI10', 'host-1', getOfficialFranchiseIdentity('csk'))).toBe(true);
    rm.joinRoom('MINI10', 'mgr-2', 'Manager 2', 'sock-2', false);
    expect(rm.pickFranchise('MINI10', 'mgr-2', getOfficialFranchiseIdentity('csk'))).toBe(false);
    expect(rm.pickFranchise('MINI10', 'mgr-2', getOfficialFranchiseIdentity('mi'))).toBe(true);

    // Starting with PENDING_OFFICIAL config is blocked
    expect(rm.startAuction('MINI10', 'host-1')).toBe(false);
    expect(events.some(e => e.event === 'error_message')).toBe(true);

    // Mega Auction continues to allow custom team names
    const megaRoom = rm.createRoom('MEGA10', 'Mega Room', 'host-2', 'Host 2', 'IPL', 'IPL_MEGA');
    expect(megaRoom.settings.auction_format).toBe('IPL_MEGA');
    expect(megaRoom.settings.selected_player_ids).toHaveLength(274);
    expect(rm.setTeamName('MEGA10', 'host-2', 'Bengaluru Blasters').success).toBe(true);
  });

  it('6. Enforces purse limits, slot limits, overseas limits, and reserve rules during Mini bidding', () => {
    const cfg = createTestOnlyMiniConfig({
      rules: {
        configOrigin: 'TEST_ONLY',
        maxSquadSize: 3,
        minSquadSize: 3,
        maxOverseasInSquad: 1,
        maxOverseasInPlayingXI: 1,
        minBidIncrementsInr: [25_00_000],
        minReservePerSlotInr: 30_00_000,
      },
      franchiseSetups: {
        csk: {
          franchiseId: 'csk',
          initialPurse: 10_00_00_000,
          retentionExpenditure: 7_00_00_000,
          remainingPurse: 3_00_00_000,
          retainedPlayers: [
            {
              playerId: 'ret-csk-os',
              fullName: 'Test Overseas Retained',
              country: 'Australia',
              role: 'Batter',
              retentionPriceInr: 4_00_00_000,
              isOverseas: true,
            },
            {
              playerId: 'ret-csk-in',
              fullName: 'Test Indian Retained',
              country: 'India',
              role: 'Bowler',
              retentionPriceInr: 3_00_00_000,
              isOverseas: false,
            },
          ],
        },
        mi: {
          franchiseId: 'mi',
          initialPurse: 10_00_00_000,
          retentionExpenditure: 9_00_00_000,
          remainingPurse: 1_00_00_000,
          retainedPlayers: [
            {
              playerId: 'ret-mi-1',
              fullName: 'MI Retention 1',
              country: 'India',
              role: 'Batter',
              retentionPriceInr: 3_00_00_000,
            },
            {
              playerId: 'ret-mi-2',
              fullName: 'MI Retention 2',
              country: 'India',
              role: 'Bowler',
              retentionPriceInr: 3_00_00_000,
            },
            {
              playerId: 'ret-mi-3',
              fullName: 'MI Retention 3',
              country: 'India',
              role: 'All-Rounder',
              retentionPriceInr: 3_00_00_000,
            },
          ],
        },
      },
    });

    const miniState = initializeMiniAuctionState(cfg).state!;
    const overseasPlayer = IPL_2027_MINI_PLAYERS.find(p => p.country !== 'India')!;
    const adaptedOverseas = getMini2027PlayerById(overseasPlayer.id)!;
    const indianPlayer = IPL_2027_MINI_PLAYERS.find(p => p.country === 'India')!;
    const adaptedIndian: Player = {
      ...getMini2027PlayerById(indianPlayer.id)!,
      base_price: 50_00_000,
    };

    const makeParticipant = (id: string, fId: string): Participant => ({
      id,
      room_code: 'BID01',
      display_name: id,
      is_host: id === 'h',
      is_connected: true,
      is_spectator: false,
      role: 'manager',
      last_active: Date.now(),
      franchise: getOfficialFranchiseIdentity(fId),
      purse_remaining: miniState.franchises[fId].remainingPurse ?? 0,
      squad: [...miniState.franchises[fId].retainedPlayers],
      has_withdrawn_current: false,
      amount_spent: 0,
      avg_purchase_price: 0,
      spent_by_role: { BAT: 0, BOWL: 0, AR: 0, WK: 0 },
      role_counts: { BAT: 0, BOWL: 0, AR: 0, WK: 0, overseas: 0 },
      squad_shortages: [],
      squad_excesses: [],
    });

    const cskParticipant = makeParticipant('h', 'csk');
    const miParticipant = makeParticipant('m2', 'mi');
    const miniSettings: RoomSettings = {
      squad_size: 3,
      purse: 10_00_00_000,
      timer_seconds: 15,
      order_type: 'auction_list',
      accelerated_round: true,
      selected_player_ids: [],
      sport_type: 'IPL',
      auction_format: 'IPL_2027_MINI',
    };

    const auctionStateBase: AuctionState = {
      room_code: 'BID01',
      phase: 'bidding',
      stage: 'main_auction',
      round_number: 1,
      current_player_index: 0,
      current_player: adaptedOverseas,
      current_bid: 0,
      current_bidder_id: null,
      timer_seconds: 15,
      timer_ends_at: Date.now() + 10_000,
      server_time: Date.now(),
      bids: [],
      withdrawn_participant_ids: [],
      total_pool_count: 10,
      remaining_pool_count: 9,
      sold_count: 0,
      unsold_count: 0,
      is_paused: false,
    };

    // CSK already has 1/1 overseas -> bidding on overseas player rejected
    const osCheck = validateBid(cskParticipant, auctionStateBase, miniSettings, 0, false, miniState);
    expect(osCheck.valid).toBe(false);
    expect(osCheck.reason).toContain('Overseas limit reached');

    // MI already has 3/3 max squad -> bidding rejected
    const slotCheck = validateBid(
      miParticipant,
      { ...auctionStateBase, current_player: adaptedIndian },
      miniSettings,
      0,
      false,
      miniState
    );
    expect(slotCheck.valid).toBe(false);
    expect(slotCheck.reason).toContain('maximum slot limit');

    // CSK has 3 Cr purse, 1 slot remaining -> explicit bid of 4 Cr exceeds purse -> rejected
    const purseCheck = validateMiniAuctionBid(
      cskParticipant,
      { ...auctionStateBase, current_player: adaptedIndian },
      miniState,
      4_00_00_000,
      true
    );
    expect(purseCheck.valid).toBe(false);
    expect(purseCheck.reason).toContain('Not enough purse');

    // CSK opening bid on Indian player at 50L succeeds
    const okCheck = validateMiniAuctionBid(
      cskParticipant,
      { ...auctionStateBase, current_player: adaptedIndian },
      miniState,
      0,
      false
    );
    expect(okCheck.valid).toBe(true);
    expect(okCheck.expectedAmount).toBe(50_00_000);
  });

  it('7. Atomically processes Mini Auction sales, rejects duplicates/negative purse, and handles unsold flow', () => {
    const { io, events } = createTrackingIo();
    const rm = new RoomManager(io);
    managersToClean.push({ rm, codes: ['SALE01'] });

    const cfg = createTestOnlyMiniConfig();
    const room = rm.createRoom('SALE01', 'Sale Room', 'u1', 'CSK Mgr', 'IPL', 'IPL_2027_MINI', cfg);
    rm.joinRoom('SALE01', 'u2', 'MI Mgr', 'sock-2', false);
    rm.pickFranchise('SALE01', 'u1', getOfficialFranchiseIdentity('csk'));
    rm.pickFranchise('SALE01', 'u2', getOfficialFranchiseIdentity('mi'));

    expect(rm.startAuction('SALE01', 'u1')).toBe(true);

    // Move directly to first player bidding (skip timers)
    rm.nextPlayer(room);
    const p1 = room.auction_state.current_player!;
    expect(p1).toBeDefined();
    room.auction_state.phase = 'bidding';
    room.auction_state.timer_ends_at = Date.now() + 15_000;

    // Simultaneous/competing bids
    expect(rm.placeBid('SALE01', 'u1', 0, false)).toBe(true); // opening bid at base price
    expect(rm.placeBid('SALE01', 'u1', 25_00_000, false)).toBe(false); // same highest bidder rejected
    expect(rm.placeBid('SALE01', 'u2', 50_00_000, false)).toBe(true); // MI outbids CSK
    const expectedPrice = p1.base_price + 50_00_000;
    expect(room.auction_state.current_bid).toBe(expectedPrice);
    expect(room.auction_state.current_bidder_id).toBe('u2');

    // Verify Socket.IO bid_success and bid_rejected emitted
    expect(events.some(e => e.event === 'bid_success')).toBe(true);
    expect(events.some(e => e.event === 'bid_rejected')).toBe(true);

    // Simulate timer expiry to sell p1 to MI (u2)
    (rm as any).handleTimerExpired(room);
    const miState = room.mini_auction_state!.franchises['mi'];
    expect(miState.remainingPurse).toBe(45_00_00_000 - expectedPrice);
    expect(miState.auctionExpenditure).toBe(expectedPrice);
    expect(miState.retentionExpenditure).toBe(75_00_00_000);
    expect(miState.totalExpenditure).toBe(75_00_00_000 + expectedPrice);
    expect(miState.auctionPurchases).toHaveLength(1);
    expect(miState.retainedPlayers).toHaveLength(1);
    expect(miState.occupiedSquadSlots).toBe(2);
    expect(miState.availableSquadSlots).toBe(23);
    expect(room.mini_auction_state!.soldPlayerIds).toContain(p1.id);

    const miParticipant = room.participants.get('u2')!;
    expect(miParticipant.purse_remaining).toBe(miState.remainingPurse);
    expect(miParticipant.squad).toHaveLength(2);

    // Scoring excludes retained player from bargain picks & auction spend fallback
    const score = calculateManagerScore(miParticipant, room.settings);
    expect(score.bargain_picks.some(b => b.player_name.includes('Test Retention'))).toBe(false);

    // Duplicate sale prevention
    const dupSale = processMiniAuctionSale(room.mini_auction_state!, miParticipant, p1, expectedPrice);
    expect(dupSale.success).toBe(false);
    expect(dupSale.reason).toContain('Duplicate sale');

    // Negative purse prevention on direct sale helper
    const cskParticipant = room.participants.get('u1')!;
    const p2 = room.pool[0];
    const overPurseSale = processMiniAuctionSale(room.mini_auction_state!, cskParticipant, p2, 999_00_00_000);
    expect(overPurseSale.success).toBe(false);
    expect(overPurseSale.reason).toContain('Insufficient purse');

    // Unsold processing on next player with no bids
    rm.nextPlayer(room);
    const pUnsold = room.auction_state.current_player!;
    room.auction_state.phase = 'bidding';
    (rm as any).handleTimerExpired(room);
    expect(room.auction_state.phase).toBe('unsold');
    expect(room.unsold_pool.filter(p => p.id === pUnsold.id)).toHaveLength(1);
    expect(room.mini_auction_state!.unsoldPlayerIds).toContain(pUnsold.id);

    // Calling processMiniAuctionUnsold again does not duplicate ID
    processMiniAuctionUnsold(room.mini_auction_state!, pUnsold);
    expect(room.mini_auction_state!.unsoldPlayerIds.filter(id => id === pUnsold.id)).toHaveLength(1);
  });

  it('restores verified retention costs and purse values from snapshots without re-deducting', async () => {
    const { io } = createTrackingIo();
    const rm1 = new RoomManager(io);
    const rm2 = new RoomManager(io);
    managersToClean.push({ rm: rm1, codes: ['RETNT1'] });
    managersToClean.push({ rm: rm2, codes: ['RETNT1'] });

    const room = rm1.createRoom(
      'RETNT1',
      'Verified retention snapshot',
      'host-retention',
      'Host',
      'IPL',
      'IPL_2027_MINI',
      createLocalDevMiniAuctionConfig()
    );
    const originalSrh = room.mini_auction_state!.franchises.srh;
    await rm1.saveRoomSnapshot('RETNT1', 'verified_retention_test');

    const restored = await rm2.restoreRoomFromSnapshot('RETNT1');
    const restoredSrh = restored!.mini_auction_state!.franchises.srh;
    expect(restoredSrh.retainedPlayers).toHaveLength(18);
    expect(restoredSrh.retentionExpenditure).toBe(originalSrh.retentionExpenditure);
    expect(restoredSrh.remainingPurse).toBe(40_15_00_000);
    expect(restoredSrh.retainedPlayers.map(player => player.player.name))
      .toEqual(originalSrh.retainedPlayers.map(player => player.player.name));
  });

  it('8. Persists and restores Mini Auction snapshots while remaining backward-compatible with Mega & PKL snapshots', async () => {
    const { io } = createTrackingIo();
    const rm1 = new RoomManager(io);
    const rm2 = new RoomManager(io);
    managersToClean.push({ rm: rm1, codes: ['SNAP01'] });
    managersToClean.push({ rm: rm2, codes: ['SNAP01', 'OLDMGA', 'OLDPKL'] });

    const cfg = createTestOnlyMiniConfig();
    const room = rm1.createRoom('SNAP01', 'Mini Snap', 'u1', 'CSK', 'IPL', 'IPL_2027_MINI', cfg);
    rm1.pickFranchise('SNAP01', 'u1', getOfficialFranchiseIdentity('csk'));
    rm1.joinRoom('SNAP01', 'u2', 'MI', 's2', false);
    rm1.pickFranchise('SNAP01', 'u2', getOfficialFranchiseIdentity('mi'));
    rm1.startAuction('SNAP01', 'u1');
    rm1.nextPlayer(room);
    const p1 = room.auction_state.current_player!;
    room.auction_state.phase = 'bidding';
    room.auction_state.timer_ends_at = Date.now() + 10_000;
    rm1.placeBid('SNAP01', 'u1', 0, false);
    (rm1 as any).handleTimerExpired(room);

    await rm1.saveRoomSnapshot('SNAP01', 'test_snapshot');
    const restoredMini = await rm2.restoreRoomFromSnapshot('SNAP01');
    expect(restoredMini).not.toBeNull();
    expect(restoredMini!.settings.auction_format).toBe('IPL_2027_MINI');
    expect(restoredMini!.mini_auction_state).toBeDefined();
    expect(restoredMini!.mini_auction_state!.soldPlayerIds).toContain(p1.id);
    expect(restoredMini!.mini_auction_state!.franchises['csk'].auctionPurchases).toHaveLength(1);
    expect(restoredMini!.participants.get('u1')!.purse_remaining).toBe(
      restoredMini!.mini_auction_state!.franchises['csk'].remainingPurse
    );

    // Restoring legacy Mega snapshot (no auction_format field) defaults to IPL_MEGA
    const legacyMegaSnapshot: SerializedRoomState = {
      room_code: 'OLDMGA',
      name: 'Legacy Mega',
      host_session_id: 'h1',
      host_disconnect_time: null,
      settings: {
        squad_size: 18,
        purse: 100_00_00_000,
        timer_seconds: 15,
        order_type: 'role',
        accelerated_round: true,
        selected_player_ids: [],
        sport_type: 'IPL',
      },
      participants: [],
      auction_state: {
        room_code: 'OLDMGA',
        phase: 'lobby',
        stage: 'lobby',
        round_number: 1,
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
        remaining_pool_count: 274,
        sold_count: 0,
        unsold_count: 0,
        is_paused: false,
      },
      pool: [],
      unsold_pool: [],
      all_completed_bids: [],
      results: null,
      stage: 'lobby',
      pending_trades: [],
      completed_trades: [],
      playing_xi_submissions: [],
      commentary_events: [],
      schema_version: 1,
      saved_at: Date.now(),
    };
    const restoredMega = await rm2.restoreRoomFromSnapshot(legacyMegaSnapshot);
    expect(restoredMega!.settings.auction_format).toBe('IPL_MEGA');
    expect(restoredMega!.mini_auction_state).toBeNull();
    expect(restoredMega!.settings.selected_player_ids).toHaveLength(274);

    // Restoring legacy PKL snapshot preserves PKL format
    const legacyPklSnapshot: SerializedRoomState = {
      ...legacyMegaSnapshot,
      room_code: 'OLDPKL',
      settings: {
        ...legacyMegaSnapshot.settings,
        sport_type: 'PKL',
        squad_size: 14,
        purse: 5_00_00_000,
      },
    };
    const restoredPkl = await rm2.restoreRoomFromSnapshot(legacyPklSnapshot);
    expect(restoredPkl!.settings.auction_format).toBe('PKL');
    expect(restoredPkl!.mini_auction_state).toBeNull();
    expect(restoredPkl!.settings.selected_player_ids).toHaveLength(235);

    // Direct restoreMiniAuctionState fallback on null recovers PENDING_OFFICIAL cleanly
    expect(restoreMiniAuctionState(null).configOrigin).toBe('PENDING_OFFICIAL');
  });

  it('9. Supports Round 2 unsold re-auction, updateSettings configuration, and preserves PKL room lifecycle', async () => {
    const { io } = createTrackingIo();
    const rm = new RoomManager(io);
    managersToClean.push({ rm, codes: ['R2MINI', 'PKL099'] });

    // Start in PENDING_OFFICIAL then configure via updateSettings
    const room = rm.createRoom('R2MINI', 'R2 Mini', 'h1', 'Host', 'IPL', 'IPL_2027_MINI');
    expect(room.mini_auction_state!.configOrigin).toBe('PENDING_OFFICIAL');
    expect(rm.startAuction('R2MINI', 'h1')).toBe(false);

    const cfg = createTestOnlyMiniConfig();
    expect(rm.updateSettings('R2MINI', 'h1', { mini_auction_config: cfg })).toBe(true);
    expect(room.mini_auction_state!.configOrigin).toBe('TEST_ONLY');

    rm.pickFranchise('R2MINI', 'h1', getOfficialFranchiseIdentity('csk'));
    rm.joinRoom('R2MINI', 'm2', 'MI', 's2', false);
    rm.pickFranchise('R2MINI', 'm2', getOfficialFranchiseIdentity('mi'));
    expect(rm.startAuction('R2MINI', 'h1')).toBe(true);

    // Restrict remaining pool to 1 player so Round 1 finishes and transitions to Round 2 (unsold_auction)
    const pOnly = room.pool[0];
    room.pool = [pOnly];
    rm.nextPlayer(room);
    room.auction_state.phase = 'bidding';
    (rm as any).handleTimerExpired(room);
    expect(room.auction_state.phase).toBe('unsold');
    expect(room.mini_auction_state!.unsoldPlayerIds).toContain(pOnly.id);

    // Transition into Round 2 Selection first, then confirm and auction the previously unsold player to CSK
    rm.nextPlayer(room);
    expect(room.auction_state.round_number).toBe(2);
    expect(room.stage).toBe('round2_selection');
    expect(room.auction_state.phase).toBe('round2_selection');

    // Both participating franchises confirm (h1 nominates pOnly, m2 nominates 0)
    expect((await rm.confirmRound2Selection('R2MINI', 'h1', [pOnly.id])).success).toBe(true);
    expect((await rm.confirmRound2Selection('R2MINI', 'm2', [])).success).toBe(true);
    expect(rm.startRound2AcceleratedAuction('R2MINI', 'h1').success).toBe(true);
    expect(room.stage).toBe('unsold_auction');

    rm.nextPlayer(room);
    expect(room.auction_state.current_player?.id).toBe(pOnly.id);
    room.auction_state.phase = 'bidding';
    room.auction_state.timer_ends_at = Date.now() + 10_000;
    expect(rm.placeBid('R2MINI', 'h1', 0, false)).toBe(true);
    (rm as any).handleTimerExpired(room);
    expect(room.mini_auction_state!.soldPlayerIds).toContain(pOnly.id);
    expect(room.mini_auction_state!.unsoldPlayerIds).not.toContain(pOnly.id);

    // Round 2 finishes directly into Final Evaluation (NO Trade Window in IPL 2027 Mini)
    rm.nextPlayer(room);
    expect(room.stage).toBe('squad_evaluation');
    expect(room.auction_state.phase).toBe('evaluation');
    expect(room.results?.mini_evaluation).toBeDefined();

    // PKL room lifecycle remains completely unaffected
    const pklRoom = rm.createRoom('PKL099', 'PKL Preservation', 'p1', 'PKL Host', 'PKL');
    expect(pklRoom.settings.auction_format).toBe('PKL');
    expect(pklRoom.mini_auction_state).toBeNull();
    expect(pklRoom.settings.selected_player_ids).toHaveLength(235);
    expect(rm.setTeamName('PKL099', 'p1', 'Patna Warriors').success).toBe(true);
  });
});
