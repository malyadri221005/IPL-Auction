import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { RoomManager } from '../room';
import {
  MAX_MINI_AUCTION_MANAGERS,
  OFFICIAL_IPL_FRANCHISES,
} from '../../src/shared/constants';
import {
  getMiniAuctionLobbyCapacity,
  initializeMiniAuctionState,
  restoreMiniAuctionState,
} from '../../src/shared/ipl-2027-mini-backend';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';
import { validateAuctionStart } from '../../src/shared/validation';
import {
  MiniAuctionRoomConfigInput,
  Participant,
} from '../../src/shared/types';
import { SerializedRoomState } from '../db';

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

function createTenFranchiseTestConfig(): MiniAuctionRoomConfigInput {
  const setups: NonNullable<MiniAuctionRoomConfigInput['franchiseSetups']> = {};
  for (const f of OFFICIAL_IPL_FRANCHISES) {
    setups[f.id] = {
      franchiseId: f.id,
      initialPurse: 120_00_00_000,
      retentionExpenditure: 60_00_00_000,
      remainingPurse: 60_00_00_000,
      retainedPlayers: [],
    };
  }
  return {
    configOrigin: 'TEST_ONLY',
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

function connectClient(port: number, userId: string, userName: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = ioClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      forceNew: true,
      auth: { userId, userName },
    });
    const timer = setTimeout(() => {
      client.disconnect();
      reject(new Error(`Timeout connecting ${userId}`));
    }, 5000);
    client.once('connect', () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once('connect_error', err => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('Phase 5: IPL 2027 Mini Auction Multiplayer Integration', () => {
  let httpServer: http.Server;
  let io: SocketIOServer;
  let roomManager: RoomManager;
  let port: number;
  const createdRooms: string[] = [];
  const openSockets: ClientSocket[] = [];

  beforeAll(async () => {
    httpServer = http.createServer((req, res) => {
      const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      const joinMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/join$/);
      if (joinMatch && req.method === 'POST') {
        let body = '';
        req.on('data', c => (body += c));
        req.on('end', () => {
          const parsed = JSON.parse(body || '{}');
          const code = joinMatch[1].toUpperCase();
          const room = roomManager.getRoom(code);
          if (!room) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Room not found' }));
            return;
          }
          const userId = parsed.session_id as string;
          const isSpectator = Boolean(parsed.is_spectator);
          const existing = room.participants.get(userId);
          const isExistingActive = Boolean(existing) && !existing!.has_exited && existing!.participation_status !== 'EXITED';
          if (room.settings.auction_format === 'IPL_2027_MINI' && !isSpectator && !isExistingActive) {
            const cap = getMiniAuctionLobbyCapacity(room.participants.values());
            if (cap.manager_count >= MAX_MINI_AUCTION_MANAGERS) {
              res.writeHead(409, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ allowed: false, code: 'ROOM_FULL', ...cap }));
              return;
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ allowed: true, reconnecting: isExistingActive }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });

    io = new SocketIOServer(httpServer, { cors: { origin: '*' } });
    io.use((socket, next) => {
      const auth = socket.handshake.auth || {};
      socket.data.userId = auth.userId;
      socket.data.userName = auth.userName;
      next();
    });

    roomManager = new RoomManager(io);

    io.on('connection', socket => {
      const userId = socket.data.userId as string;
      const userName = socket.data.userName as string;

      socket.on('room_join', data => {
        const code = (data?.room_code || '').toUpperCase();
        const wasInRoom = socket.rooms.has(code);
        const joined = roomManager.joinRoom(code, userId, userName, socket.id, Boolean(data?.is_spectator));
        if (!joined) {
          const existing = roomManager.getRoom(code);
          socket.emit('error_message', {
            code: existing?.settings.auction_format === 'IPL_2027_MINI' ? 'ROOM_FULL' : 'JOIN_REJECTED',
            message: 'Room is full (10/10 managers).',
          });
          return;
        }
        if (!wasInRoom) {
          socket.join(code);
          socket.emit('state_sync', roomManager.getStateSyncPayload(joined));
        }
      });

      socket.on('franchise_pick', data => {
        const ok = roomManager.pickFranchise(data.room_code, userId, data.franchise);
        if (!ok) {
          socket.emit('error_message', {
            code: 'FRANCHISE_REJECTED',
            message: 'Franchise unavailable, locked, or already occupied.',
          });
        }
      });

      socket.on('set_team_name', data => {
        const res = roomManager.setTeamName(data.room_code, userId, data.team_name);
        if (!res.success) {
          socket.emit('error_message', { message: res.reason });
        }
      });

      socket.on('toggle_spectator', data => {
        roomManager.setSpectatorMode(data.room_code, userId, Boolean(data.is_spectator));
      });

      socket.on('disconnect', () => {
        roomManager.handleDisconnect(socket.id);
      });
    });

    await new Promise<void>(resolve => {
      httpServer.listen(0, '127.0.0.1', () => {
        port = (httpServer.address() as any).port;
        resolve();
      });
    });
  });

  afterEach(() => {
    while (openSockets.length > 0) {
      openSockets.pop()!.disconnect();
    }
    while (createdRooms.length > 0) {
      roomManager.removeRoom(createdRooms.pop()!);
    }
  });

  afterAll(async () => {
    roomManager.stopPeriodicSnapshotLoop();
    io.close();
    await new Promise<void>(resolve => httpServer.close(() => resolve()));
  });

  it('1. Enforces MAX_MINI_AUCTION_MANAGERS = 10 across room join, HTTP join API, Socket.IO, and spectator promotion', async () => {
    const code = 'MNCAP1';
    createdRooms.push(code);
    roomManager.createRoom(code, 'Cap Test', 'u-1', 'Mgr 1', 'IPL', 'IPL_2027_MINI');

    // Join managers 1..10
    for (let i = 1; i <= 10; i++) {
      const joined = roomManager.joinRoom(code, `u-${i}`, `Mgr ${i}`, `sock-${i}`, false);
      expect(joined).not.toBeNull();
    }
    const room = roomManager.getRoom(code)!;
    expect(getMiniAuctionLobbyCapacity(room.participants.values())).toEqual({
      manager_count: 10,
      max_managers: 10,
      claimed_franchises_count: 0,
      available_franchises_count: 10,
      is_full: true,
    });

    // 11th manager via RoomManager is rejected
    expect(roomManager.joinRoom(code, 'u-11', 'Mgr 11', 'sock-11', false)).toBeNull();
    expect(room.participants.has('u-11')).toBe(false);

    // 11th manager via HTTP /api/rooms/:code/join gets 409 ROOM_FULL
    const httpRes = await new Promise<{ status: number; body: any }>(resolve => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: `/api/rooms/${code}/join`,
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        },
        res => {
          let raw = '';
          res.on('data', d => (raw += d));
          res.on('end', () => resolve({ status: res.statusCode || 500, body: JSON.parse(raw) }));
        }
      );
      req.write(JSON.stringify({ session_id: 'u-11', is_spectator: false }));
      req.end();
    });
    expect(httpRes.status).toBe(409);
    expect(httpRes.body.code).toBe('ROOM_FULL');

    // 11th manager via Socket.IO receives ROOM_FULL error and does NOT receive state_sync
    const sock11 = await connectClient(port, 'u-11', 'Mgr 11');
    openSockets.push(sock11);
    let receivedSync = false;
    sock11.on('state_sync', () => {
      receivedSync = true;
    });
    const sockErr = await new Promise<any>(resolve => {
      sock11.once('error_message', resolve);
      sock11.emit('room_join', { room_code: code, display_name: 'Mgr 11', session_id: 'u-11' });
    });
    expect(sockErr.code).toBe('ROOM_FULL');
    await new Promise(r => setTimeout(r, 80));
    expect(receivedSync).toBe(false);

    // Spectator CAN still join when managers are 10/10, but CANNOT switch to manager
    const specSocket = await connectClient(port, 'spec-1', 'Spec 1');
    openSockets.push(specSocket);
    const specSync = await new Promise<any>(resolve => {
      specSocket.once('state_sync', resolve);
      specSocket.emit('room_join', {
        room_code: code,
        display_name: 'Spec 1',
        session_id: 'spec-1',
        is_spectator: true,
      });
    });
    expect(specSync.mini_lobby_capacity.manager_count).toBe(10);
    expect(roomManager.setSpectatorMode(code, 'spec-1', false)).toBe(false);
    expect(room.participants.get('spec-1')?.is_spectator).toBe(true);
  });

  it('2. Assigns each of the 10 franchises once, locks selection, rejects custom names/franchises, and prevents simultaneous races', async () => {
    const code = 'MNLK01';
    createdRooms.push(code);
    roomManager.createRoom(code, 'Lock Test', 'u-1', 'Host 1', 'IPL', 'IPL_2027_MINI');

    const clients: ClientSocket[] = [];
    for (let i = 1; i <= 3; i++) {
      const c = await connectClient(port, `u-${i}`, `User ${i}`);
      clients.push(c);
      openSockets.push(c);
      await new Promise<void>(resolve => {
        c.once('state_sync', () => resolve());
        c.emit('room_join', { room_code: code, display_name: `User ${i}`, session_id: `u-${i}` });
      });
    }

    // Simultaneous race: u-2 and u-3 both try to claim CSK at the same instant
    const results = await Promise.all([
      new Promise<'ok' | 'err'>(resolve => {
        clients[1].once('state_sync', p => {
          const owner = p.participants.find((m: any) => m.franchise?.id === 'csk');
          resolve(owner?.id === 'u-2' ? 'ok' : 'err');
        });
        clients[1].once('error_message', () => resolve('err'));
        clients[1].emit('franchise_pick', { room_code: code, session_id: 'u-2', franchise: OFFICIAL_IPL_FRANCHISES[0] });
      }),
      new Promise<'ok' | 'err'>(resolve => {
        clients[2].once('state_sync', p => {
          const owner = p.participants.find((m: any) => m.franchise?.id === 'csk');
          resolve(owner?.id === 'u-3' ? 'ok' : 'err');
        });
        clients[2].once('error_message', () => resolve('err'));
        clients[2].emit('franchise_pick', { room_code: code, session_id: 'u-3', franchise: OFFICIAL_IPL_FRANCHISES[0] });
      }),
    ]);
    expect(results.filter(r => r === 'ok')).toHaveLength(1);
    expect(results.filter(r => r === 'err')).toHaveLength(1);

    // Winner of CSK cannot switch to MI once locked
    const winnerId = roomManager.getRoom(code)!.participants.get('u-2')?.franchise?.id === 'csk' ? 'u-2' : 'u-3';
    const loserId = winnerId === 'u-2' ? 'u-3' : 'u-2';
    expect(roomManager.pickFranchise(code, winnerId, OFFICIAL_IPL_FRANCHISES[1])).toBe(false);
    expect(roomManager.getRoom(code)!.participants.get(winnerId)!.franchise?.id).toBe('csk');

    // Loser claims MI, custom franchise and custom team name rejected
    expect(roomManager.pickFranchise(code, loserId, OFFICIAL_IPL_FRANCHISES[1])).toBe(true);
    expect(
      roomManager.pickFranchise(code, 'u-1', { id: 'custom_x', name: 'My Custom', short_code: 'MC', color: '#123456' })
    ).toBe(false);
    expect(roomManager.setTeamName(code, 'u-1', 'Super Rebels').success).toBe(false);

    // Fill remaining 7 users and verify all 10 unique franchises can be held simultaneously
    for (let i = 4; i <= 10; i++) {
      roomManager.joinRoom(code, `u-${i}`, `User ${i}`, `sock-${i}`, false);
    }
    expect(roomManager.pickFranchise(code, 'u-1', OFFICIAL_IPL_FRANCHISES[2])).toBe(true); // RCB
    for (let i = 4; i <= 10; i++) {
      expect(roomManager.pickFranchise(code, `u-${i}`, OFFICIAL_IPL_FRANCHISES[i - 1])).toBe(true);
    }
    const room = roomManager.getRoom(code)!;
    const cap = getMiniAuctionLobbyCapacity(room.participants.values());
    expect(cap.claimed_franchises_count).toBe(10);
    expect(cap.available_franchises_count).toBe(0);
    expect(cap.is_full).toBe(true);
  });

  it('3. Synchronizes lobby state across clients and requires 10/10 franchises + non-pending config to start', async () => {
    const code = 'MNSYN1';
    createdRooms.push(code);
    roomManager.createRoom(code, 'Sync Test', 'u-1', 'Host 1', 'IPL', 'IPL_2027_MINI');

    const c1 = await connectClient(port, 'u-1', 'Host 1');
    const c2 = await connectClient(port, 'u-2', 'Mgr 2');
    openSockets.push(c1, c2);

    await new Promise<void>(resolve => {
      c1.once('state_sync', () => resolve());
      c1.emit('room_join', { room_code: code, display_name: 'Host 1', session_id: 'u-1' });
    });

    const c2SyncPromise = new Promise<any>(resolve => c2.once('state_sync', resolve));
    c2.emit('room_join', { room_code: code, display_name: 'Mgr 2', session_id: 'u-2' });
    const c2Sync = await c2SyncPromise;
    expect(c2Sync.mini_lobby_capacity.manager_count).toBe(2);

    // Selecting franchise on c2 broadcasts updated availability to c1
    const c1UpdatePromise = new Promise<any>(resolve => c1.once('state_sync', resolve));
    c2.emit('franchise_pick', { room_code: code, session_id: 'u-2', franchise: OFFICIAL_IPL_FRANCHISES[0] });
    const c1Updated = await c1UpdatePromise;
    expect(c1Updated.mini_lobby_capacity.claimed_franchises_count).toBe(1);
    expect(c1Updated.mini_lobby_capacity.available_franchises_count).toBe(9);

    // Assign all 10 users with franchises while config is still PENDING_OFFICIAL
    expect(roomManager.pickFranchise(code, 'u-1', OFFICIAL_IPL_FRANCHISES[1])).toBe(true);
    for (let i = 3; i <= 10; i++) {
      roomManager.joinRoom(code, `u-${i}`, `Mgr ${i}`, `sock-${i}`, false);
      expect(roomManager.pickFranchise(code, `u-${i}`, OFFICIAL_IPL_FRANCHISES[i - 1])).toBe(true);
    }

    const room = roomManager.getRoom(code)!;
    // Full lobby (10/10) with PENDING_OFFICIAL config is STILL blocked from starting
    const pendingStartCheck = validateAuctionStart(
      room.participants.get('u-1'),
      Array.from(room.participants.values()),
      room.settings,
      282,
      undefined,
      room.mini_auction_state
    );
    expect(pendingStartCheck.valid).toBe(false);
    expect(roomManager.startAuction(code, 'u-1')).toBe(false);

    // Load 10-franchise TEST_ONLY config, kick 10th manager -> 9/10 must STILL fail startAuction
    const tenCfg = createTenFranchiseTestConfig();
    expect(roomManager.updateSettings(code, 'u-1', { mini_auction_config: tenCfg })).toBe(true);
    expect(roomManager.kickParticipant(code, 'u-1', 'u-10')).toBe(true);
    expect(roomManager.startAuction(code, 'u-1')).toBe(false);

    // Re-add 10th manager & claim 10th franchise -> 10/10 starts cleanly
    expect(roomManager.joinRoom(code, 'u-10', 'Mgr 10', 'sock-10', false)).not.toBeNull();
    expect(roomManager.pickFranchise(code, 'u-10', OFFICIAL_IPL_FRANCHISES[9])).toBe(true);
    expect(roomManager.startAuction(code, 'u-1')).toBe(true);
  });

  it('4. Handles temporary disconnect, duplicate tab/session reconnect, lobby exit franchise release, and snapshot deduplication', async () => {
    const code = 'MNRCN1';
    createdRooms.push(code);
    const room = roomManager.createRoom(code, 'Reconnect Test', 'u-1', 'Host 1', 'IPL', 'IPL_2027_MINI');
    roomManager.pickFranchise(code, 'u-1', OFFICIAL_IPL_FRANCHISES[0]);

    for (let i = 2; i <= 10; i++) {
      roomManager.joinRoom(code, `u-${i}`, `Mgr ${i}`, `sock-${i}`, false);
      roomManager.pickFranchise(code, `u-${i}`, OFFICIAL_IPL_FRANCHISES[i - 1]);
    }

    // Manager u-2 disconnects temporarily -> retains franchise and slot (still 10/10)
    roomManager.handleDisconnect('sock-2');
    expect(room.participants.get('u-2')?.is_connected).toBe(false);
    expect(room.participants.get('u-2')?.franchise?.id).toBe(OFFICIAL_IPL_FRANCHISES[1].id);
    expect(roomManager.joinRoom(code, 'u-11', 'Extra 11', 'sock-11', false)).toBeNull();

    // Manager u-2 refreshes / reconnects from another tab -> succeeds even at 10/10, no duplicate entry
    const rejoined = roomManager.joinRoom(code, 'u-2', 'Mgr 2', 'sock-2-refresh', false);
    expect(rejoined).not.toBeNull();
    expect(room.participants.size).toBe(10);
    expect(room.participants.get('u-2')?.franchise?.id).toBe(OFFICIAL_IPL_FRANCHISES[1].id);
    expect(room.participants.get('u-2')?.is_connected).toBe(true);

    // Host disconnects and reconnects without losing host role or franchise
    roomManager.handleDisconnect('sock-1');
    expect(roomManager.joinRoom(code, 'u-1', 'Host 1', 'sock-1-new', false)).not.toBeNull();
    expect(room.participants.get('u-1')?.is_host).toBe(true);
    expect(room.participants.get('u-1')?.franchise?.id).toBe(OFFICIAL_IPL_FRANCHISES[0].id);

    // Legitimate leaveRoom in lobby releases MI franchise & frees slot 10
    expect(roomManager.leaveRoom(code, 'u-2')).toBe(true);
    expect(room.participants.get('u-2')?.franchise).toBeNull();
    expect(getMiniAuctionLobbyCapacity(room.participants.values()).available_franchises_count).toBe(1);

    // New manager u-11 can now join & claim the released MI franchise
    expect(roomManager.joinRoom(code, 'u-11', 'New Mgr 11', 'sock-11', false)).not.toBeNull();
    expect(roomManager.pickFranchise(code, 'u-11', OFFICIAL_IPL_FRANCHISES[1])).toBe(true);

    // Snapshot save + restore preserves all 10 unique assignments
    await roomManager.saveRoomSnapshot(code, 'mini_10_save');
    const rmRestored = new RoomManager(io);
    const restored = await rmRestored.restoreRoomFromSnapshot(code);
    expect(restored).not.toBeNull();
    expect(getMiniAuctionLobbyCapacity(restored!.participants.values()).claimed_franchises_count).toBe(10);

    // Defensive check: corrupted snapshot attempting duplicate CSK assignment & 11th manager is sanitized
    const corruptSnap: SerializedRoomState = {
      room_code: 'CORRUP',
      name: 'Corrupt Mini',
      host_session_id: 'u-1',
      host_disconnect_time: null,
      settings: {
        ...room.settings,
        auction_format: 'IPL_2027_MINI',
      },
      participants: Array.from({ length: 11 }, (_, idx): Participant => ({
        id: `c-${idx + 1}`,
        room_code: 'CORRUP',
        display_name: `Corrupt ${idx + 1}`,
        is_host: idx === 0,
        is_connected: false,
        is_spectator: false,
        role: idx === 0 ? 'host' : 'manager',
        last_active: Date.now(),
        franchise: idx < 2 ? OFFICIAL_IPL_FRANCHISES[0] : OFFICIAL_IPL_FRANCHISES[idx % 10],
        purse_remaining: 60_00_00_000,
        squad: [],
        has_withdrawn_current: false,
        amount_spent: 0,
        avg_purchase_price: 0,
        spent_by_role: { BAT: 0, BOWL: 0, AR: 0, WK: 0 },
        role_counts: { BAT: 0, BOWL: 0, AR: 0, WK: 0, overseas: 0 },
        squad_shortages: [],
        squad_excesses: [],
      })),
      auction_state: room.auction_state,
      pool: [],
      unsold_pool: [],
      all_completed_bids: [],
      results: null,
      stage: 'lobby',
      pending_trades: [],
      completed_trades: [],
      playing_xi_submissions: [],
      commentary_events: [],
      mini_auction_state: restoreMiniAuctionState(null),
      schema_version: 1,
      saved_at: Date.now(),
    };
    const sanitized = await rmRestored.restoreRoomFromSnapshot(corruptSnap);
    createdRooms.push('CORRUP');
    expect(getMiniAuctionLobbyCapacity(sanitized!.participants.values()).manager_count).toBe(10);
    const cskHolders = Array.from(sanitized!.participants.values()).filter(p => p.franchise?.id === 'csk');
    expect(cskHolders).toHaveLength(1);
    expect(sanitized!.participants.get('c-11')?.is_spectator).toBe(true);
    rmRestored.removeRoom('CORRUP');
  });

  it('5. Enforces auction bidding permissions (no unassigned manager or spectator bids) and allows 10/10 play', () => {
    const code = 'MNBID1';
    createdRooms.push(code);
    const cfg = createTenFranchiseTestConfig();
    const room = roomManager.createRoom(code, 'Bid Perms', 'u-1', 'Host', 'IPL', 'IPL_2027_MINI', cfg);
    roomManager.pickFranchise(code, 'u-1', OFFICIAL_IPL_FRANCHISES[0]);
    for (let i = 2; i <= 10; i++) {
      roomManager.joinRoom(code, `u-${i}`, `Mgr ${i}`, `sock-${i}`, false);
      roomManager.pickFranchise(code, `u-${i}`, OFFICIAL_IPL_FRANCHISES[i - 1]);
    }
    roomManager.joinRoom(code, 'spec-bid', 'Spec', 'sock-spec', true);
    expect(roomManager.startAuction(code, 'u-1')).toBe(true);

    roomManager.nextPlayer(room);
    room.auction_state.phase = 'bidding';
    room.auction_state.timer_ends_at = Date.now() + 15_000;

    // Spectator cannot bid
    expect(roomManager.placeBid(code, 'spec-bid', 0, false)).toBe(false);

    // Assigned manager can bid
    expect(roomManager.placeBid(code, 'u-2', 0, false)).toBe(true);

    // Strip franchise defensively to simulate unassigned user -> bid strictly rejected
    room.participants.get('u-3')!.franchise = null;
    expect(roomManager.placeBid(code, 'u-3', 25_00_000, false)).toBe(false);
  });

  it('6. Preserves Mega Auction (>10 managers + custom teams) and PKL rules untouched', () => {
    const megaCode = 'MGA12P';
    const pklCode = 'PKL12P';
    createdRooms.push(megaCode, pklCode);

    // Mega Auction allows 12+ managers & custom team names
    const megaRoom = roomManager.createRoom(megaCode, 'Big Mega', 'm-1', 'Mgr 1', 'IPL', 'IPL_MEGA');
    for (let i = 2; i <= 12; i++) {
      expect(roomManager.joinRoom(megaCode, `m-${i}`, `Mgr ${i}`, `sock-m-${i}`, false)).not.toBeNull();
    }
    expect(megaRoom.participants.size).toBe(12);
    expect(roomManager.setTeamName(megaCode, 'm-11', 'Hyderabad Hurricanes').success).toBe(true);
    expect(roomManager.setTeamName(megaCode, 'm-12', 'Jaipur Jaguars').success).toBe(true);

    // PKL remains untouched (12 PKL teams, 235 pool, custom team names / PKL franchises intact)
    const pklRoom = roomManager.createRoom(pklCode, 'PKL Arena', 'k-1', 'PKL 1', 'PKL');
    expect(pklRoom.settings.auction_format).toBe('PKL');
    expect(pklRoom.settings.selected_player_ids).toHaveLength(ALL_PKL_PLAYERS.length);
    for (let i = 2; i <= 12; i++) {
      expect(roomManager.joinRoom(pklCode, `k-${i}`, `PKL ${i}`, `sock-k-${i}`, false)).not.toBeNull();
    }
    expect(pklRoom.participants.size).toBe(12);
    expect(roomManager.setTeamName(pklCode, 'k-1', 'Patna Raiders').success).toBe(true);

    // Also verify initializeMiniAuctionState preserves pending vs verified cleanly
    const cfg = createTenFranchiseTestConfig();
    expect(initializeMiniAuctionState(cfg).success).toBe(true);
  });
});
