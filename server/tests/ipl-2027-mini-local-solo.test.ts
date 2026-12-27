import { describe, it, expect, afterEach, vi } from 'vitest';
import { RoomManager } from '../room';
import {
  MAX_MINI_AUCTION_MANAGERS,
  OFFICIAL_IPL_FRANCHISES,
  getRequiredMiniAuctionManagers,
} from '../../src/shared/constants';
import {
  buildMiniAuctionPool,
  createLocalDevMiniAuctionConfig,
  createInitialMiniAuctionStateForRoom,
  initializeMiniAuctionState,
  processMiniAuctionSale,
} from '../../src/shared/ipl-2027-mini-backend';
import { IPL_2027_OFFICIAL_RETENTIONS } from '../../src/shared/ipl-2027-retention-data';
import { Participant } from '../../src/shared/types';
import { validateAuctionStart } from '../../src/shared/validation';

vi.mock('../db', async () => {
  const actual = await vi.importActual<typeof import('../db')>('../db');
  return {
    ...actual,
    persistRoomSnapshot: vi.fn(async () => true),
    loadLatestRoomSnapshot: vi.fn(async () => null),
    recordBidEvent: vi.fn(async () => true),
    persistResults: vi.fn(async () => true),
  };
});

function createNoopIo(): any {
  return {
    to: () => ({ emit: () => {} }),
    emit: () => {},
  };
}

describe('IPL 2027 Mini Auction Localhost Solo Testing Override', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('requires 10 managers by default and ignores solo override in production', () => {
    expect(getRequiredMiniAuctionManagers()).toBe(MAX_MINI_AUCTION_MANAGERS);

    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_MINI_AUCTION_MIN_MANAGERS', '1');
    vi.stubEnv('NEXT_PUBLIC_MINI_AUCTION_LOCAL_TEST', 'true');

    expect(getRequiredMiniAuctionManagers()).toBe(MAX_MINI_AUCTION_MANAGERS);
    expect(createInitialMiniAuctionStateForRoom().configOrigin).toBe('PENDING_OFFICIAL');
  });

  it('allows single-user Mini Auction start in development when local test env vars are enabled', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_MINI_AUCTION_MIN_MANAGERS', '1');
    vi.stubEnv('NEXT_PUBLIC_MINI_AUCTION_LOCAL_TEST', 'true');

    expect(getRequiredMiniAuctionManagers()).toBe(1);

    const rm = new RoomManager(createNoopIo());
    const room = rm.createRoom('SOLO01', 'Solo Mini Test', 'host-1', 'Host User', 'IPL', 'IPL_2027_MINI');
    expect(room.mini_auction_state?.configOrigin).toBe('VERIFIED_OFFICIAL');

    const csk = OFFICIAL_IPL_FRANCHISES[0];
    expect(rm.pickFranchise('SOLO01', 'host-1', csk)).toBe(true);
    expect(room.participants.get('host-1')?.squad).toHaveLength(19);
    expect(room.participants.get('host-1')?.purse_remaining).toBe(28_05_00_000);

    const validation = validateAuctionStart(
      room.participants.get('host-1'),
      Array.from(room.participants.values()),
      room.settings,
      282,
      undefined,
      room.mini_auction_state
    );
    expect(validation.valid).toBe(true);

    expect(rm.startAuction('SOLO01', 'host-1')).toBe(true);
    expect(room.auction_state.phase).toBe('starting');
    expect(room.pool.length).toBe(282);

    rm.removeRoom('SOLO01');
  });

  it('initializes each franchise from verified retention costs and excludes retained players from auctioning', () => {
    const initialized = initializeMiniAuctionState(createLocalDevMiniAuctionConfig());
    expect(initialized.success).toBe(true);
    const state = initialized.state!;
    const expectedPurses: Record<string, number> = {
      csk: 28_05_00_000,
      mi: 32_60_00_000,
      rcb: 14_15_00_000,
      srh: 40_15_00_000,
      kkr: 41_65_00_000,
      rr: 27_05_00_000,
      dc: 39_50_00_000,
      pbks: 18_60_00_000,
      gt: 8_75_00_000,
      lsg: 47_45_00_000,
    };

    expect(Object.keys(state.franchises)).toHaveLength(10);
    for (const [franchiseId, remainingPurse] of Object.entries(expectedPurses)) {
      const franchise = state.franchises[franchiseId];
      expect(franchise.configStatus).toBe('VERIFIED_OFFICIAL');
      expect(franchise.initialPurse).toBe(130_00_00_000);
      expect(franchise.remainingPurse).toBe(remainingPurse);
      expect(franchise.retainedPlayers.length).toBeGreaterThan(0);
      expect(franchise.occupiedSquadSlots).toBe(franchise.retainedPlayers.length);
      expect(franchise.availableSquadSlots).toBe(25 - franchise.retainedPlayers.length);
      expect(franchise.overseasPlayerCount).toBe(
        franchise.retainedPlayers.filter(player => player.is_overseas).length
      );
      expect(franchise.remainingPurse).toBe(
        franchise.initialPurse! - franchise.retentionExpenditure!
      );
    }

    const srh = state.franchises.srh;
    expect(srh.retentionExpenditure).toBe(89_85_00_000);
    expect(srh.remainingPurse).toBe(40_15_00_000);
    expect(srh.availableSquadSlots).toBe(7);
    expect(srh.retainedPlayers.map(player => player.player.name)).toContain('Heinrich Klaasen');
    expect(srh.retainedPlayers.find(player => player.player.name === 'Heinrich Klaasen')?.retention_price)
      .toBe(23_00_00_000);

    const auctionPool = buildMiniAuctionPool(state);
    const auctionNames = new Set(auctionPool.map(player => player.name.toLowerCase()));
    for (const franchise of Object.values(state.franchises)) {
      for (const retained of franchise.retainedPlayers) {
        expect(auctionPool.some(player => player.id === retained.player_id)).toBe(false);
        expect(auctionNames.has(retained.player.name.toLowerCase())).toBe(false);
      }
    }

    const retained = srh.retainedPlayers[0];
    const sale = processMiniAuctionSale(
      state,
      { id: 'manager-srh', franchise: { id: 'srh' } } as Participant,
      retained.player,
      retained.retention_price!
    );
    expect(sale.success).toBe(false);
    expect(sale.reason).toContain('retained');

    expect(IPL_2027_OFFICIAL_RETENTIONS.map(franchise => franchise.retainedPlayerCount))
      .toHaveLength(10);
  });
});
