import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StickyBidDock } from '../../src/components/StickyBidDock';
import { RoomManager } from '../room';
import { OFFICIAL_IPL_FRANCHISES } from '../../src/shared/constants';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { createLocalDevMiniAuctionConfig } from '../../src/shared/ipl-2027-mini-backend';
import { getBidButtonStatus, validateBid } from '../../src/shared/validation';
import {
  AuctionState,
  MiniAuctionRoomConfigInput,
  Participant,
  Player,
  RoomSettings,
} from '../../src/shared/types';

const { snapshotStore } = vi.hoisted(() => ({
  snapshotStore: new Map<string, any>(),
}));

vi.mock('../db', async () => {
  const actual = await vi.importActual<typeof import('../db')>('../db');
  return {
    ...actual,
    persistRoomSnapshot: vi.fn(async (stateData: any) => {
      snapshotStore.set(stateData.room_code.toUpperCase(), JSON.parse(JSON.stringify(stateData)));
      return true;
    }),
    loadLatestRoomSnapshot: vi.fn(async (roomCode: string) => {
      const stored = snapshotStore.get(roomCode.toUpperCase());
      return stored ? JSON.parse(JSON.stringify(stored)) : null;
    }),
    recordBidEvent: vi.fn(async () => true),
    persistResults: vi.fn(async () => true),
  };
});

function createSpyIo() {
  const emitted: Array<{ room: string; event: string; payload: any }> = [];
  const io: any = {
    to: (room: string) => ({
      emit: (event: string, payload: any) => {
        emitted.push({ room, event, payload });
      },
    }),
    emit: (event: string, payload: any) => {
      emitted.push({ room: '*', event, payload });
    },
  };
  return { io, emitted };
}

function makeMiniTestConfig(): MiniAuctionRoomConfigInput {
  const base = createLocalDevMiniAuctionConfig();
  return {
    ...base,
    configOrigin: 'TEST_ONLY',
    allowTestPartialLobby: true,
    rules: {
      ...base.rules,
      configOrigin: 'TEST_ONLY',
    },
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    ...ALL_PLAYERS[0],
    id: overrides.id || 'p-test-1',
    name: overrides.name || 'Test Player',
    country: overrides.country || 'Australia',
    role: overrides.role || 'Batter',
    base_price: overrides.base_price ?? 2_00_00_000,
    batting_style: overrides.batting_style || 'Right-handed',
    bowling_style: overrides.bowling_style || 'None',
  };
}

describe('QA Final Fixes: StickyBidDock miniAuctionState & Expired-Timer Recovery', () => {
  beforeEach(() => {
    snapshotStore.clear();
  });

  describe('1. StickyBidDock client-side disabling with miniAuctionState', () => {
    it('disables all bid buttons when Mini Auction overseas cap (8/8) is reached and keeps Indian player bidding enabled', () => {
      const { io } = createSpyIo();
      const rm = new RoomManager(io);
      const miniConfig = makeMiniTestConfig();

      const room = rm.createRoom('STKY01', 'Sticky Dock Mini Test', 'host-1', 'Host', 'IPL', 'IPL_2027_MINI', miniConfig);

      const miFranchise = OFFICIAL_IPL_FRANCHISES.find(f => f.short_code === 'MI')!;
      rm.pickFranchise('STKY01', 'host-1', miFranchise);

      const miniState = room.mini_auction_state!;
      const fState = miniState.franchises[miFranchise.id.toLowerCase()]!;
      // Simulate franchise already at maxOverseas (8/8), still has squad slots & plenty of purse
      const maxOverseas = miniState.rules.maxOverseasInSquad ?? 8;
      fState.overseasPlayerCount = maxOverseas;
      fState.availableOverseasSlots = 0;
      fState.availableSquadSlots = Math.max(2, fState.availableSquadSlots ?? 2);
      fState.remainingPurse = 30_00_00_000;

      const participant: Participant = {
        ...room.participants.get('host-1')!,
        purse_remaining: fState.remainingPurse,
      };

      const overseasPlayer = makePlayer({
        id: 'os-star-1',
        name: 'Pat Overseas',
        country: 'Australia',
        base_price: 2_00_00_000,
      });

      const auctionState: AuctionState = {
        ...room.auction_state,
        phase: 'bidding',
        is_paused: false,
        current_player: overseasPlayer,
        current_bid: 2_00_00_000,
        current_bidder_id: null,
        timer_ends_at: Date.now() + 20_000,
      };

      const settings: RoomSettings = room.settings;

      // Without miniAuctionState, standard status would allow bidding, whereas with miniAuctionState it must disable
      const statusWithMini = getBidButtonStatus(participant, auctionState, settings, 25_00_000, miniState);
      expect(statusWithMini.disabled).toBe(true);
      expect(statusWithMini.reason?.toLowerCase()).toContain('overseas');

      // Server-side authoritative validation also rejects
      const serverCheck = validateBid(participant, auctionState, settings, statusWithMini.targetAmount, false, miniState);
      expect(serverCheck.valid).toBe(false);

      // Render StickyBidDock with overseas player & miniAuctionState -> all 3 bid buttons + pass (4 buttons total, all bid buttons disabled)
      const htmlOverseas = renderToStaticMarkup(
        React.createElement(StickyBidDock, {
          participant,
          auctionState,
          settings,
          miniAuctionState: miniState,
          onBid: () => {},
          onWithdraw: () => {},
        })
      );

      // Extract disabled state on the 3 bid increment buttons (+25L, +50L, +1Cr)
      const disabledMatches = htmlOverseas.match(/disabled=""/g) || [];
      // 3 increment buttons are disabled while PASS/WITHDRAW stays enabled
      expect(disabledMatches.length).toBe(3);
      expect(htmlOverseas.toLowerCase()).toContain('overseas limit reached');

      // Now switch current player to an Indian domestic player -> bid buttons MUST be enabled
      const indianPlayer = makePlayer({
        id: 'ind-star-1',
        name: 'Rinku Indian',
        country: 'India',
        base_price: 1_00_00_000,
      });
      const domesticAuctionState: AuctionState = {
        ...auctionState,
        current_player: indianPlayer,
        current_bid: 1_00_00_000,
      };

      const statusDomestic = getBidButtonStatus(participant, domesticAuctionState, settings, 25_00_000, miniState);
      expect(statusDomestic.disabled).toBe(false);

      const htmlDomestic = renderToStaticMarkup(
        React.createElement(StickyBidDock, {
          participant,
          auctionState: domesticAuctionState,
          settings,
          miniAuctionState: miniState,
          onBid: () => {},
          onWithdraw: () => {},
        })
      );
      const disabledDomestic = htmlDomestic.match(/disabled=""/g) || [];
      expect(disabledDomestic.length).toBe(0);
    });
  });

  describe('2. Expired-timer recovery in restoreRoomFromSnapshot', () => {
    it('processes expired Mini Auction bidding timer via authoritative processMiniAuctionSale, persists snapshot, prevents duplicate sales & duplicate voice emissions', async () => {
      const { io: io1 } = createSpyIo();
      const rm1 = new RoomManager(io1);
      const miniConfig = makeMiniTestConfig();

      const room = rm1.createRoom('REC001', 'Mini Recovery Sold', 'host-1', 'Host', 'IPL', 'IPL_2027_MINI', miniConfig);

      const miFranchise = OFFICIAL_IPL_FRANCHISES.find(f => f.short_code === 'MI')!;
      const cskFranchise = OFFICIAL_IPL_FRANCHISES.find(f => f.short_code === 'CSK')!;

      rm1.pickFranchise('REC001', 'host-1', miFranchise);
      rm1.joinRoom('REC001', 'mgr-2', 'CSK Manager', 'sock-m2');
      rm1.pickFranchise('REC001', 'mgr-2', cskFranchise);

      const buyer = room.participants.get('mgr-2')!;
      const prePurse = buyer.purse_remaining;
      const preFState = room.mini_auction_state!.franchises[cskFranchise.id.toLowerCase()]!;
      const preSlots = preFState.availableSquadSlots!;
      const preOverseas = preFState.overseasPlayerCount;

      const player = makePlayer({
        id: 'rec-os-1',
        name: 'Recovered Overseas Star',
        country: 'England',
        base_price: 2_00_00_000,
      });

      const finalBid = 4_50_00_000;
      room.stage = 'unsold_auction';
      room.auction_state.stage = 'unsold_auction';
      room.auction_state.round_number = 2;
      room.auction_state.round1_completed = true;
      room.auction_state.phase = 'bidding';
      room.auction_state.current_player = player;
      room.auction_state.current_bid = finalBid;
      room.auction_state.current_bidder_id = 'mgr-2';
      room.auction_state.is_paused = false;
      room.auction_state.timer_ends_at = Date.now() - 8000; // Expired during crash
      room.auction_state.bids = [
        {
          id: 'b-1',
          player_id: player.id,
          participant_id: 'host-1',
          franchise_name: miFranchise.name,
          franchise_short_code: miFranchise.short_code,
          franchise_color: miFranchise.color,
          amount: 2_00_00_000,
          timestamp: Date.now() - 12000,
        },
        {
          id: 'b-2',
          player_id: player.id,
          participant_id: 'mgr-2',
          franchise_name: cskFranchise.name,
          franchise_short_code: cskFranchise.short_code,
          franchise_color: cskFranchise.color,
          amount: finalBid,
          timestamp: Date.now() - 10000,
        },
      ];

      await rm1.saveRoomSnapshot('REC001', 'mid_bidding_before_crash');

      // Server restart 1 -> restore from snapshot
      const { io: io2, emitted: emitted2 } = createSpyIo();
      const rm2 = new RoomManager(io2);
      const restored = await rm2.restoreRoomFromSnapshot('REC001');
      expect(restored).toBeDefined();

      // Verify NO duplicate gavel / voice Socket.IO events were emitted during recovery
      expect(emitted2.filter(e => e.event === 'player_sold')).toHaveLength(0);
      expect(emitted2.filter(e => e.event === 'player_unsold')).toHaveLength(0);

      // Verify authoritative state updates across participant AND mini_auction_state
      const restoredBuyer = restored!.participants.get('mgr-2')!;
      const postFState = restored!.mini_auction_state!.franchises[cskFranchise.id.toLowerCase()]!;

      expect(restored!.auction_state.phase).toBe('sold');
      expect(restored!.auction_state.is_paused).toBe(true);
      expect(restored!.auto_paused_reason).toBe('server_restart');
      expect(restored!.auction_state.sold_count).toBe(1);

      expect(restoredBuyer.purse_remaining).toBe(prePurse - finalBid);
      expect(restoredBuyer.squad.filter(s => s.player_id === player.id)).toHaveLength(1);

      expect(postFState.remainingPurse).toBe(prePurse - finalBid);
      expect(postFState.availableSquadSlots).toBe(preSlots - 1);
      expect(postFState.overseasPlayerCount).toBe(preOverseas + 1);
      expect(postFState.auctionPurchases.filter(p => p.player_id === player.id)).toHaveLength(1);
      expect(restored!.mini_auction_state!.soldPlayerIds).toContain(player.id);

      expect(restored!.all_completed_bids).toHaveLength(1);
      expect(restored!.all_completed_bids[0]).toMatchObject({
        player_id: player.id,
        final_price: finalBid,
        winner_id: 'mgr-2',
        round_number: 2,
        sequence_number: 1,
        bids_count: 2,
      });

      // Verify recovered state was persisted to snapshot immediately AFTER timer resolution
      const persistedSnap = snapshotStore.get('REC001');
      expect(persistedSnap.auction_state.phase).toBe('sold');
      expect(persistedSnap.mini_auction_state.soldPlayerIds).toContain(player.id);
      expect(persistedSnap.all_completed_bids).toHaveLength(1);

      // Simulate a second crash/restart while snapshot still has phase='bidding' or from persisted snapshot -> no duplicate sale
      const { io: io3, emitted: emitted3 } = createSpyIo();
      const rm3 = new RoomManager(io3);
      const restoredTwice = await rm3.restoreRoomFromSnapshot('REC001');
      expect(restoredTwice).toBeDefined();
      expect(restoredTwice!.participants.get('mgr-2')!.purse_remaining).toBe(prePurse - finalBid);
      expect(restoredTwice!.participants.get('mgr-2')!.squad.filter(s => s.player_id === player.id)).toHaveLength(1);
      expect(restoredTwice!.mini_auction_state!.franchises[cskFranchise.id.toLowerCase()]!.auctionPurchases.filter(p => p.player_id === player.id)).toHaveLength(1);
      expect(restoredTwice!.all_completed_bids).toHaveLength(1);
      expect(emitted3.filter(e => e.event === 'player_sold')).toHaveLength(0);

      // When host reconnects, state_sync synchronizes resolved mini state and auto-resumes without emitting player_sold
      rm3.joinRoom('REC001', 'host-1', 'Host', 'sock-host-rejoin');
      const syncEvents = emitted3.filter(e => e.event === 'state_sync');
      expect(syncEvents.length).toBeGreaterThanOrEqual(1);
      expect(emitted3.filter(e => e.event === 'player_sold')).toHaveLength(0);
    });

    it('processes expired Mini Auction bidding timer with no bids via processMiniAuctionUnsold without duplicate entries or voice events', async () => {
      const { io: io1 } = createSpyIo();
      const rm1 = new RoomManager(io1);
      const miniConfig = makeMiniTestConfig();

      const room = rm1.createRoom('REC002', 'Mini Recovery Unsold', 'host-1', 'Host', 'IPL', 'IPL_2027_MINI', miniConfig);

      const miFranchise = OFFICIAL_IPL_FRANCHISES.find(f => f.short_code === 'MI')!;
      rm1.pickFranchise('REC002', 'host-1', miFranchise);

      const unsoldPlayer = makePlayer({
        id: 'rec-unsold-1',
        name: 'Recovered Unsold Player',
        country: 'India',
        base_price: 50_00_000,
      });

      room.stage = 'main_auction';
      room.auction_state.stage = 'main_auction';
      room.auction_state.round_number = 1;
      room.auction_state.phase = 'bidding';
      room.auction_state.current_player = unsoldPlayer;
      room.auction_state.current_bid = 50_00_000;
      room.auction_state.current_bidder_id = null;
      room.auction_state.is_paused = false;
      room.auction_state.timer_ends_at = Date.now() - 5000;

      await rm1.saveRoomSnapshot('REC002', 'mid_bidding_no_bids');

      const { io: io2, emitted: emitted2 } = createSpyIo();
      const rm2 = new RoomManager(io2);
      const restored = await rm2.restoreRoomFromSnapshot('REC002');

      expect(restored).toBeDefined();
      expect(restored!.auction_state.phase).toBe('unsold');
      expect(restored!.auction_state.is_paused).toBe(true);
      expect(restored!.auto_paused_reason).toBe('server_restart');
      expect(restored!.auction_state.unsold_count).toBe(1);
      expect(restored!.unsold_pool.filter(p => p.id === unsoldPlayer.id)).toHaveLength(1);
      expect(restored!.mini_auction_state!.unsoldPlayerIds).toContain(unsoldPlayer.id);
      expect(emitted2.filter(e => e.event === 'player_unsold')).toHaveLength(0);

      // Snapshot persisted cleanly with unsold status
      const persistedSnap = snapshotStore.get('REC002');
      expect(persistedSnap.auction_state.phase).toBe('unsold');
      expect(persistedSnap.mini_auction_state.unsoldPlayerIds).toContain(unsoldPlayer.id);
    });
  });
});
