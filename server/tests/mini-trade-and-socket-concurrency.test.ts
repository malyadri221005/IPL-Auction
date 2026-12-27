import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { RoomManager } from '../room';
import { OFFICIAL_IPL_FRANCHISES } from '../../src/shared/constants';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import {
  createInitialMiniAuctionStateForRoom,
  validateMiniAuctionTradeSwap,
  executeMiniAuctionTradeSwap,
} from '../../src/shared/ipl-2027-mini-backend';
import { MiniAuctionRoomConfigInput, Player } from '../../src/shared/types';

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

function makeMiniConfig(allowPartial = true): MiniAuctionRoomConfigInput {
  const setups: NonNullable<MiniAuctionRoomConfigInput['franchiseSetups']> = {};
  for (const f of OFFICIAL_IPL_FRANCHISES) {
    setups[f.id] = {
      franchiseId: f.id,
      initialPurse: 120_00_00_000,
      retentionExpenditure: 70_00_00_000,
      remainingPurse: 50_00_00_000,
      retainedPlayers: [],
    };
  }
  return {
    configOrigin: 'TEST_ONLY',
    allowTestPartialLobby: allowPartial,
    rules: {
      configOrigin: 'TEST_ONLY',
      maxSquadSize: 25,
      minSquadSize: 18,
      maxOverseasInSquad: 8,
      maxOverseasInPlayingXI: 4,
      minBidIncrementsInr: [25_00_000, 50_00_000, 1_00_00_000],
      minReservePerSlotInr: null,
    },
    franchiseSetups: setups,
  };
}

function makePlayer(id: string, name: string, overseas: boolean): Player {
  return {
    ...ALL_PLAYERS[0],
    id,
    name,
    role: 'Batter',
    country: overseas ? 'Australia' : 'India',
    nationality: overseas ? 'Australia' : 'India',
    base_price: 2_00_00_000,
    player_points: 750,
    capped: true,
    team: 'Pool',
  };
}

describe('Mini Auction Trade Caps & Multi-Client Socket.IO Concurrency', () => {
  let httpServer: http.Server;
  let io: SocketIOServer;
  let roomManager: RoomManager;
  let port = 0;

  beforeEach(async () => {
    snapshotStore.clear();
    httpServer = http.createServer();
    io = new SocketIOServer(httpServer, { cors: { origin: '*' } });
    io.use((socket, next) => {
      if (socket.handshake.auth?.user) {
        (socket as any).user = socket.handshake.auth.user;
        return next();
      }
      next(new Error('Missing auth user'));
    });
    roomManager = new RoomManager(io);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 3015;
        resolve();
      });
    });

    io.on('connection', (socket) => {
      const user = (socket as any).user;
      socket.on('join_room', (data, cb) => {
        const joined = roomManager.joinRoom(
          data.room_code,
          user.id,
          user.name,
          socket.id
        );
        if (joined && data.franchise) {
          roomManager.pickFranchise(data.room_code, user.id, data.franchise);
        }
        if (joined) {
          socket.join(data.room_code);
        }
        if (typeof cb === 'function') {
          cb({ success: Boolean(joined), error: joined ? undefined : 'Failed to join room' });
        }
      });

      socket.on('place_bid', (data) => {
        const ok = roomManager.placeBid(
          data.room_code,
          user.id,
          data.increment ?? data.amount,
          Boolean(data.is_explicit_amount)
        );
        if (!ok) {
          socket.emit('error_message', { message: 'Bid rejected' });
        }
      });
    });
  });

  afterEach(async () => {
    roomManager?.stopPeriodicSnapshotLoop();
    if (typeof (httpServer as any).closeAllConnections === 'function') {
      (httpServer as any).closeAllConnections();
    }
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('1. Disables Trade Window for IPL 2027 Mini rooms while preserving reusable trade helpers and snapshot safety', async () => {
    const config = makeMiniConfig(true);
    const room = roomManager.createRoom(
      'MTRD01',
      'Mini Trade Disabled Room',
      'u1',
      'Host MI',
      'IPL',
      'IPL_2027_MINI',
      config
    );
    roomManager.pickFranchise(room.room_code, 'u1', OFFICIAL_IPL_FRANCHISES[0]);
    roomManager.joinRoom(room.room_code, 'u2', 'Team CSK', 'sock-2');
    roomManager.pickFranchise(room.room_code, 'u2', OFFICIAL_IPL_FRANCHISES[1]);

    room.mini_auction_state = createInitialMiniAuctionStateForRoom(config);
    const u1 = room.participants.get('u1')!;
    const u2 = room.participants.get('u2')!;
    const f1 = room.mini_auction_state.franchises[u1.franchise!.id.toLowerCase()];
    const f2 = room.mini_auction_state.franchises[u2.franchise!.id.toLowerCase()];

    // MI already has 8 overseas players + 1 domestic player
    const miDom = makePlayer('dom-mi-1', 'MI Indian Star', false);
    f1.auctionPurchases.push({ player_id: miDom.id, player: miDom, bought_for: 2_00_00_000, timestamp: 1, is_retained: false });
    for (let i = 1; i <= 8; i++) {
      const ov = makePlayer(`ov-mi-${i}`, `MI Overseas ${i}`, true);
      f1.auctionPurchases.push({ player_id: ov.id, player: ov, bought_for: 2_00_00_000, timestamp: 1, is_retained: false });
    }
    f1.overseasPlayerCount = 8;
    f1.indianPlayerCount = 1;
    f1.availableOverseasSlots = 0;

    // CSK has 1 overseas + 1 domestic player
    const cskOv = makePlayer('ov-csk-1', 'CSK Overseas 1', true);
    const cskDom = makePlayer('dom-csk-1', 'CSK Indian 1', false);
    f2.auctionPurchases.push(
      { player_id: cskOv.id, player: cskOv, bought_for: 2_00_00_000, timestamp: 1, is_retained: false },
      { player_id: cskDom.id, player: cskDom, bought_for: 2_00_00_000, timestamp: 1, is_retained: false }
    );
    f2.overseasPlayerCount = 1;
    f2.indianPlayerCount = 1;
    f2.availableOverseasSlots = 7;

    u1.squad = [...f1.auctionPurchases];
    u2.squad = [...f2.auctionPurchases];

    // IPL 2027 Mini must reject Trade Window transitions and live trade proposals
    room.auction_state.round1_completed = true;
    room.auction_state.round2_completed = true;
    expect(roomManager.isTradingEligible(room)).toBe(false);
    expect(roomManager.transitionStage(room.room_code, 'u1', 'trading_window', 180)).toBe(false);

    const blockedProposal = roomManager.proposeTrade(room.room_code, 'u1', 'u2', 'ov-mi-1', cskOv.id);
    expect(blockedProposal.success).toBe(false);
    expect(blockedProposal.error).toMatch(/disabled for IPL 2027 Mini/i);

    // Reusable trade helpers remain intact for other sports/competitions
    const badHelper = validateMiniAuctionTradeSwap(room.mini_auction_state, u1, u2, miDom, cskOv);
    expect(badHelper.valid).toBe(false);
    expect(badHelper.reason).toMatch(/overseas limit/i);

    const okHelper = executeMiniAuctionTradeSwap(room.mini_auction_state, u1, u2, f1.auctionPurchases[1].player, cskOv);
    expect(okHelper.success).toBe(true);
    expect(f1.overseasPlayerCount).toBe(8);
    expect(f1.auctionPurchases.some((p) => p.player_id === cskOv.id)).toBe(true);

    // Legacy Mini trading_window snapshot recovers directly to Final Evaluation
    room.stage = 'trading_window';
    room.auction_state.stage = 'trading_window';
    room.auction_state.phase = 'trading';
    room.auction_state.stage_ends_at = Date.now() + 60_000;
    await roomManager.saveRoomSnapshot(room.room_code, 'legacy_mini_trade');

    const restoredManager = new RoomManager(io);
    const restored = await restoredManager.restoreRoomFromSnapshot(room.room_code);
    expect(restored).not.toBeNull();
    expect(restored!.stage).toBe('squad_evaluation');
    expect(restored!.auction_state.phase).toBe('evaluation');
    expect(restored!.results?.mini_evaluation).toBeDefined();
    restoredManager.stopPeriodicSnapshotLoop();
    restoredManager.removeRoom(room.room_code);
  });

  it('2. Synchronizes 1 auctioneer + 2 bidding teams under simultaneous concurrent bids and reconnects cleanly', async () => {
    const room = roomManager.createRoom(
      'SOCK01',
      'Socket Concurrency Arena',
      'host-1',
      'Auctioneer',
      'IPL'
    );
    roomManager.pickFranchise(room.room_code, 'host-1', OFFICIAL_IPL_FRANCHISES[0]);
    room.pool = [ALL_PLAYERS[0], ALL_PLAYERS[1]];
    room.settings.timer_seconds = 15;

    const connectClient = (user: { id: string; name: string }): Promise<ClientSocket> =>
      new Promise((resolve, reject) => {
        const client = ioClient(`http://127.0.0.1:${port}`, {
          auth: { user },
          transports: ['websocket'],
        });
        client.on('connect', () => resolve(client));
        client.on('connect_error', reject);
      });

    const hostClient = await connectClient({ id: 'host-1', name: 'Auctioneer' });
    const bidder1 = await connectClient({ id: 'bidder-1', name: 'RCB Bidder' });
    const bidder2 = await connectClient({ id: 'bidder-2', name: 'CSK Bidder' });

    const joinViaSocket = (client: ClientSocket, franchise: any) =>
      new Promise<any>((resolve) => {
        client.emit('join_room', { room_code: room.room_code, franchise }, resolve);
      });

    const jHost = await joinViaSocket(hostClient, OFFICIAL_IPL_FRANCHISES[0]);
    const j1 = await joinViaSocket(bidder1, OFFICIAL_IPL_FRANCHISES[1]);
    const j2 = await joinViaSocket(bidder2, OFFICIAL_IPL_FRANCHISES[2]);
    expect(jHost.success).toBe(true);
    expect(j1.success).toBe(true);
    expect(j2.success).toBe(true);

    // Host starts auction and transitions to active bidding window
    expect(roomManager.startAuction(room.room_code, 'host-1')).toBe(true);
    roomManager.nextPlayer(room);
    roomManager.startBiddingPhase(room);

    const currentPlayer = room.auction_state.current_player!;
    expect(currentPlayer).not.toBeNull();
    const openingBid = currentPlayer.base_price;

    // Two bidding teams fire simultaneous opening bids at exact same price -> only 1 succeeds
    const bidder1Errors: string[] = [];
    const bidder2Errors: string[] = [];
    bidder1.on('error_message', (e) => bidder1Errors.push(e.message));
    bidder2.on('error_message', (e) => bidder2Errors.push(e.message));
    bidder1.on('bid_rejected', (e) => bidder1Errors.push(e.reason));
    bidder2.on('bid_rejected', (e) => bidder2Errors.push(e.reason));

    const hostSawBid = new Promise<any>((resolve) => {
      hostClient.once('bid_success', (payload: any) => resolve(payload));
    });

    bidder1.emit('place_bid', {
      room_code: room.room_code,
      amount: openingBid,
      is_explicit_amount: true,
    });
    bidder2.emit('place_bid', {
      room_code: room.room_code,
      amount: openingBid,
      is_explicit_amount: true,
    });

    const bidEvent = await hostSawBid;
    expect(bidEvent.auction_state.current_bid).toBe(openingBid);
    expect(['bidder-1', 'bidder-2']).toContain(bidEvent.auction_state.current_bidder_id);
    // Simultaneous losing bidder gets rejected cleanly without double-bidding or corrupting state
    await new Promise((r) => setTimeout(r, 80));
    expect(bidder1Errors.length + bidder2Errors.length).toBeGreaterThanOrEqual(1);
    expect(room.current_player_bid_count).toBe(1);

    // Simulate network drop and reconnect -> verify participant state recovers
    roomManager.handleDisconnect(bidder2.id!);
    bidder2.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    expect(room.participants.get('bidder-2')?.is_connected).toBe(false);

    const bidder2Reconnected = await connectClient({ id: 'bidder-2', name: 'CSK Bidder' });
    const reJoin = await joinViaSocket(bidder2Reconnected, OFFICIAL_IPL_FRANCHISES[2]);
    expect(reJoin.success).toBe(true);
    expect(room.participants.get('bidder-2')?.is_connected).toBe(true);

    hostClient.disconnect();
    bidder1.disconnect();
    bidder2Reconnected.disconnect();
  });
});
