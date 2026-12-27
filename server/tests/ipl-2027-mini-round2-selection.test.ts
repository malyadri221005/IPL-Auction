import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { RoomManager } from '../room';
import { OFFICIAL_IPL_FRANCHISES } from '../../src/shared/constants';
import { createLocalDevMiniAuctionConfig } from '../../src/shared/ipl-2027-mini-backend';
import { MiniAuctionRoomConfigInput } from '../../src/shared/types';
import { db, prisma } from '../../src/lib/db';

const TEST_ROOM_CODES = ['R2SEL1', 'R2ZERO', 'R2PERS'];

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

describe('IPL 2027 Mini Auction – Round 2 Selection, Host Confirmation & Trade Removal', () => {
  let httpServer: http.Server;
  let io: SocketIOServer;
  let roomManager: RoomManager;
  let port = 0;

  beforeEach(async () => {
    await db.round2FranchiseSelection.deleteMany({});
    await prisma.room.deleteMany({ where: { room_code: { in: TEST_ROOM_CODES } } }).catch(() => {});
    httpServer = http.createServer();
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
        const room = roomManager.joinRoom(data.room_code, userId, userName, socket.id, Boolean(data?.is_spectator));
        if (room) {
          socket.join(room.room_code);
          socket.emit('state_sync', roomManager.getStateSyncPayload(room));
        }
      });

      socket.on('round2_selection_update', data => {
        const res = roomManager.updateRound2Selection(data.room_code, userId, data.player_ids);
        if (!res.success) socket.emit('error_message', { message: res.error });
      });

      socket.on('round2_selection_confirm', async data => {
        const res = await roomManager.confirmRound2Selection(data.room_code, userId, data.player_ids);
        if (!res.success) socket.emit('error_message', { message: res.error });
      });

      socket.on('round2_start_accelerated', data => {
        const res = roomManager.startRound2AcceleratedAuction(data.room_code, userId, data.order_type);
        if (!res.success) socket.emit('error_message', { message: res.error });
      });

      socket.on('round2_skip_to_evaluation', data => {
        const res = roomManager.proceedFromZeroSelectionToEvaluation(data.room_code, userId);
        if (!res.success) socket.emit('error_message', { message: res.error });
      });

      socket.on('stage_change', data => {
        const ok = roomManager.transitionStage(data.room_code, userId, data.stage, data.duration_seconds);
        if (!ok) socket.emit('error_message', { message: 'Stage transition rejected' });
      });
    });

    await new Promise<void>(resolve => {
      httpServer.listen(0, '127.0.0.1', () => {
        port = (httpServer.address() as any).port;
        resolve();
      });
    });
  });

  afterEach(async () => {
    roomManager?.stopPeriodicSnapshotLoop();
    if (typeof (httpServer as any).closeAllConnections === 'function') {
      (httpServer as any).closeAllConnections();
    }
    io.close();
    await new Promise<void>(resolve => httpServer.close(() => resolve()));
    await db.round2FranchiseSelection.deleteMany({});
    await prisma.room.deleteMany({ where: { room_code: { in: TEST_ROOM_CODES } } }).catch(() => {});
  });

  function setupMiniRoomWithFranchises(roomCode: string, count = 3) {
    const cfg = makeMiniTestConfig();
    const room = roomManager.createRoom(roomCode, 'IPL 2027 Mini Test', 'u1', 'Host CSK', 'IPL', 'IPL_2027_MINI', cfg);
    roomManager.pickFranchise(roomCode, 'u1', OFFICIAL_IPL_FRANCHISES[0]); // CSK
    for (let i = 2; i <= count; i++) {
      roomManager.joinRoom(roomCode, `u${i}`, `Mgr ${i}`, `sock-${i}`, false);
      roomManager.pickFranchise(roomCode, `u${i}`, OFFICIAL_IPL_FRANCHISES[i - 1]);
    }
    expect(roomManager.startAuction(roomCode, 'u1')).toBe(true);
    return room;
  }

  function resolveCurrentPlayerAsSold(roomCode: string, buyerId: string) {
    const room = roomManager.getRoom(roomCode)!;
    roomManager.nextPlayer(room);
    roomManager.startBiddingPhase(room);
    const player = room.auction_state.current_player!;
    expect(roomManager.placeBid(roomCode, buyerId, player.base_price, true)).toBe(true);
    (roomManager as any).handleTimerExpired(room);
    expect(room.auction_state.phase).toBe('sold');
    return player;
  }

  function resolveCurrentPlayerAsUnsold(roomCode: string) {
    const room = roomManager.getRoom(roomCode)!;
    roomManager.nextPlayer(room);
    roomManager.startBiddingPhase(room);
    const player = room.auction_state.current_player!;
    (roomManager as any).handleTimerExpired(room);
    expect(room.auction_state.phase).toBe('unsold');
    return player;
  }

  it('1. Supports adding/removing players, multiple-player selection, zero-player confirmation, selection locking, and prevents host start until all confirm', async () => {
    const room = setupMiniRoomWithFranchises('R2SEL1', 3); // CSK (u1), MI (u2), RCB (u3)
    const pSoldR1 = room.pool[0];
    const pUnsold1 = room.pool[1];
    const pUnsold2 = room.pool[2];
    const pUnsold3 = room.pool[3];
    const origPrice1 = pUnsold1.base_price;
    const origPrice2 = pUnsold2.base_price;

    room.pool = [pSoldR1, pUnsold1, pUnsold2, pUnsold3];
    resolveCurrentPlayerAsSold('R2SEL1', 'u1');
    resolveCurrentPlayerAsUnsold('R2SEL1');
    resolveCurrentPlayerAsUnsold('R2SEL1');
    resolveCurrentPlayerAsUnsold('R2SEL1');
    expect(room.pool.length).toBe(0);

    // Round 1 completes -> opens Round 2 Franchise Player Selection
    roomManager.nextPlayer(room);
    expect(room.stage).toBe('round2_selection');
    expect(room.auction_state.phase).toBe('round2_selection');
    expect(room.auction_state.round1_completed).toBe(true);
    expect(room.auction_state.round2_completed).toBe(false);

    const initialSummary = roomManager.buildRound2SelectionSummary(room);
    expect(initialSummary.eligible_unsold_players.map(p => p.id)).toEqual([pUnsold1.id, pUnsold2.id, pUnsold3.id]);
    expect(initialSummary.total_participating_franchises).toBe(3);
    expect(initialSummary.pending_count).toBe(3);
    expect(initialSummary.can_start_round2).toBe(false);

    // Rejects selecting Round 1 sold player or retained player
    const invalidSoldPick = roomManager.updateRound2Selection('R2SEL1', 'u1', [pSoldR1.id]);
    expect(invalidSoldPick.success).toBe(false);
    const retainedId = room.mini_auction_state!.retainedPlayerIds[0];
    const invalidRetainedPick = roomManager.updateRound2Selection('R2SEL1', 'u1', [retainedId]);
    expect(invalidRetainedPick.success).toBe(false);

    // u1 adds 2 players, then removes 1, then adds another (multiple-player selection before confirmation)
    expect(roomManager.updateRound2Selection('R2SEL1', 'u1', [pUnsold1.id, pUnsold2.id]).success).toBe(true);
    expect(roomManager.buildRound2SelectionSummary(room).selections.find(s => s.participant_id === 'u1')?.selected_count).toBe(2);

    expect(roomManager.updateRound2Selection('R2SEL1', 'u1', [pUnsold1.id]).success).toBe(true);
    expect(roomManager.buildRound2SelectionSummary(room).selections.find(s => s.participant_id === 'u1')?.selected_count).toBe(1);

    expect(roomManager.updateRound2Selection('R2SEL1', 'u1', [pUnsold1.id, pUnsold2.id]).success).toBe(true);
    expect((await roomManager.confirmRound2Selection('R2SEL1', 'u1')).success).toBe(true);

    // Locked after confirmation: cannot edit or re-confirm
    const lockedUpdate = roomManager.updateRound2Selection('R2SEL1', 'u1', [pUnsold3.id]);
    expect(lockedUpdate.success).toBe(false);
    expect(lockedUpdate.error).toMatch(/locked/i);
    const lockedConfirm = await roomManager.confirmRound2Selection('R2SEL1', 'u1', []);
    expect(lockedConfirm.success).toBe(false);

    // u2 also selects pUnsold2 (duplicate across franchises!) and confirms
    expect((await roomManager.confirmRound2Selection('R2SEL1', 'u2', [pUnsold2.id])).success).toBe(true);

    // Host CANNOT start Round 2 while u3 is still pending confirmation!
    const preConfirmStart = roomManager.startRound2AcceleratedAuction('R2SEL1', 'u1');
    expect(preConfirmStart.success).toBe(false);
    expect(preConfirmStart.error).toMatch(/waiting for all franchises/i);

    const midSummary = roomManager.buildRound2SelectionSummary(room);
    expect(midSummary.confirmed_count).toBe(2);
    expect(midSummary.pending_count).toBe(1);
    expect(midSummary.pending_franchises.map(f => f.franchise_short_code)).toEqual(['RCB']);
    expect(midSummary.total_nominations).toBe(3); // u1=2, u2=1
    expect(midSummary.total_unique_players).toBe(2); // deduplicated: pUnsold1, pUnsold2
    expect(midSummary.can_start_round2).toBe(false);

    // u3 explicitly confirms 0 players
    expect((await roomManager.confirmRound2Selection('R2SEL1', 'u3', [])).success).toBe(true);
    const readySummary = roomManager.buildRound2SelectionSummary(room);
    expect(readySummary.all_confirmed).toBe(true);
    expect(readySummary.can_start_round2).toBe(true);
    expect(readySummary.all_zero_selected).toBe(false);

    // Non-host cannot start Round 2; host starts Round 2
    expect(roomManager.startRound2AcceleratedAuction('R2SEL1', 'u2').success).toBe(false);
    const startRes = roomManager.startRound2AcceleratedAuction('R2SEL1', 'u1', 'auction_list');
    expect(startRes.success).toBe(true);
    expect(startRes.playerCount).toBe(2);

    // Duplicate selections merged, only selected unsold players enter Round 2, original base prices preserved
    expect(room.stage).toBe('unsold_auction');
    expect(room.pool.map(p => p.id)).toEqual([pUnsold1.id, pUnsold2.id]);
    expect(room.pool[0].base_price).toBe(origPrice1);
    expect(room.pool[1].base_price).toBe(origPrice2);
    expect(room.unsold_pool.map(p => p.id)).toEqual([pUnsold3.id]); // unselected stays unsold

    // Existing bidding engine works identically in Round 2 (sell pUnsold1 to MI, pUnsold2 stays unsold)
    const soldR2 = resolveCurrentPlayerAsSold('R2SEL1', 'u2');
    expect(soldR2.id).toBe(pUnsold1.id);
    const unsoldR2 = resolveCurrentPlayerAsUnsold('R2SEL1');
    expect(unsoldR2.id).toBe(pUnsold2.id);

    // Round 2 finishes -> transitions DIRECTLY to Final Evaluation (NO Trade Window!)
    roomManager.nextPlayer(room);
    expect(room.stage).toBe('squad_evaluation');
    expect(room.auction_state.phase).toBe('evaluation');
    expect(room.auction_state.round2_completed).toBe(true);
    expect(roomManager.isTradingEligible(room)).toBe(false);
    expect(roomManager.transitionStage('R2SEL1', 'u1', 'trading_window', 180)).toBe(false);

    // Final Evaluation includes Round 1 + Round 2 sales and remaining unsold players (pUnsold3 + pUnsold2)
    const miniEval = room.results?.mini_evaluation;
    expect(miniEval).toBeDefined();
    expect(miniEval!.totalPlayersSold).toBe(2);
    expect(miniEval!.unsoldPlayers.map(u => u.playerId)).toEqual(expect.arrayContaining([pUnsold2.id, pUnsold3.id]));
  });

  it('2. Allows safe transition directly to Final Evaluation when all participating franchises confirm 0 players', async () => {
    const room = setupMiniRoomWithFranchises('R2ZERO', 2); // CSK (u1), MI (u2)
    const pUnsold1 = room.pool[0];
    room.pool = [pUnsold1];
    resolveCurrentPlayerAsUnsold('R2ZERO');
    roomManager.nextPlayer(room);

    expect(room.stage).toBe('round2_selection');
    expect((await roomManager.confirmRound2Selection('R2ZERO', 'u1', [])).success).toBe(true);
    expect((await roomManager.confirmRound2Selection('R2ZERO', 'u2', [])).success).toBe(true);

    const summary = roomManager.buildRound2SelectionSummary(room);
    expect(summary.all_confirmed).toBe(true);
    expect(summary.total_unique_players).toBe(0);
    expect(summary.can_start_round2).toBe(false);
    expect(summary.all_zero_selected).toBe(true);

    // Starting an empty Round 2 auction is blocked
    const emptyStart = roomManager.startRound2AcceleratedAuction('R2ZERO', 'u1');
    expect(emptyStart.success).toBe(false);

    // Proceeding directly to Final Evaluation succeeds safely
    const evalRes = roomManager.proceedFromZeroSelectionToEvaluation('R2ZERO', 'u1');
    expect(evalRes.success).toBe(true);
    expect(room.stage).toBe('squad_evaluation');
    expect(room.auction_state.phase).toBe('evaluation');
    expect(room.auction_state.round2_completed).toBe(true);
    expect(room.results?.mini_evaluation?.unsoldPlayers.some(u => u.playerId === pUnsold1.id)).toBe(true);
  });

  it('3. Persists confirmed selections across refresh & server restart via DB + snapshot and syncs over Socket.IO', async () => {
    const room = setupMiniRoomWithFranchises('R2PERS', 2);
    const pUnsold1 = room.pool[0];
    const pUnsold2 = room.pool[1];
    room.pool = [pUnsold1, pUnsold2];
    resolveCurrentPlayerAsUnsold('R2PERS');
    resolveCurrentPlayerAsUnsold('R2PERS');
    roomManager.nextPlayer(room);
    expect(room.stage).toBe('round2_selection');

    const c1: ClientSocket = ioClient(`http://127.0.0.1:${port}`, {
      auth: { userId: 'u1', userName: 'Host CSK' },
      transports: ['websocket'],
    });
    const c2: ClientSocket = ioClient(`http://127.0.0.1:${port}`, {
      auth: { userId: 'u2', userName: 'Mgr MI' },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise<void>(r => c1.once('connect', () => r())),
      new Promise<void>(r => c2.once('connect', () => r())),
    ]);

    try {
      c1.emit('room_join', { room_code: 'R2PERS' });
      c2.emit('room_join', { room_code: 'R2PERS' });
      await new Promise(r => setTimeout(r, 80));

      const u1ConfirmedOnHost = new Promise<any>(resolve => {
        c1.on('round2_selection_updated', (s: any) => {
          if (s.confirmed_count === 1) resolve(s);
        });
      });

      c2.emit('round2_selection_confirm', { room_code: 'R2PERS', player_ids: [pUnsold1.id] });
      const liveSummary = await u1ConfirmedOnHost;
      expect(liveSummary.selections.find((s: any) => s.participant_id === 'u2')?.is_confirmed).toBe(true);

      // Verify DB row persisted in round2FranchiseSelection
      const dbRows = await db.round2FranchiseSelection.findMany({ where: { room_code: 'R2PERS' } });
      expect(dbRows).toHaveLength(1);
      expect(dbRows[0].is_confirmed).toBe(true);
      expect(dbRows[0].selected_player_ids).toEqual([pUnsold1.id]);

      // Simulate server restart: fresh RoomManager restores from snapshot + DB
      await roomManager.saveRoomSnapshot('R2PERS', 'before_restart');
      const restartedManager = new RoomManager(io);
      try {
        const restored = await restartedManager.restoreRoomFromSnapshot('R2PERS');
        expect(restored).not.toBeNull();
        expect(restored!.stage).toBe('round2_selection');
        expect(restored!.auction_state.phase).toBe('round2_selection');

        const restoredSummary = restartedManager.buildRound2SelectionSummary(restored!);
        const restoredMI = restoredSummary.selections.find(s => s.franchise_short_code === 'MI');
        expect(restoredMI?.is_confirmed).toBe(true);
        expect(restoredMI?.selected_player_ids).toEqual([pUnsold1.id]);

        // Locked after restart too!
        expect(restartedManager.updateRound2Selection('R2PERS', 'u2', [pUnsold2.id]).success).toBe(false);

        // u1 confirms after restart -> host can start Round 2
        expect((await restartedManager.confirmRound2Selection('R2PERS', 'u1', [pUnsold2.id])).success).toBe(true);
        expect(restartedManager.startRound2AcceleratedAuction('R2PERS', 'u1', 'auction_list').success).toBe(true);
        expect(restored!.stage).toBe('unsold_auction');
        expect(restored!.pool.map(p => p.id)).toEqual([pUnsold1.id, pUnsold2.id]);
      } finally {
        restartedManager.stopPeriodicSnapshotLoop();
        restartedManager.removeRoom('R2PERS');
      }
    } finally {
      c1.disconnect();
      c2.disconnect();
    }
  });
});
