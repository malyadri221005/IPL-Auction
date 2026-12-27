import {
  AuctionFormat,
  AuctionPhase,
  AuctionResults,
  AuctionState,
  AuctionTerminatedPayload,
  Bid,
  ChatMessage,
  CommentaryEvent,
  EliteBidChallengePublicState,
  EliteBidChallengeServerState,
  EliteBidSubmissionRecord,
  FranchiseIdentity,
  MiniAuctionRoomConfigInput,
  MiniAuctionRoomState,
  OrderType,
  Participant,
  Player,
  PlayingXIScoreBreakdown,
  PlayingXISubmission,
  Reaction,
  RoomSettings,
  Round2FranchiseSelectionEntry,
  Round2SelectionSummary,
  SportType,
  TradeOffer,
  TradeTransaction,
  WorkflowStage,
} from '../src/shared/types';
import { ALL_PLAYERS, getPlayerById } from '../src/shared/player-data';
import { ALL_PKL_PLAYERS, getPklPlayerById } from '../src/shared/pkl-player-data';
import {
  generateCategoryWiseSequence,
  fisherYatesShuffle,
  getPlayerCategory,
  PlayerAuctionCategory,
} from '../src/shared/player-sequence';
import { buildPlayerIntroduction } from '../src/shared/voice-templates';
import {
  DEFAULT_ROOM_SETTINGS,
  DEFAULT_PKL_ROOM_SETTINGS,
  MIN_RESERVE_PER_SLOT,
  formatCurrency,
  getMinAuctionParticipants,
  MAX_ROOM_PARTICIPANTS,
  MAX_MINI_AUCTION_MANAGERS,
  getRequiredMiniAuctionManagers,
} from '../src/shared/constants';
import { validateBid, validateAuctionStart } from '../src/shared/validation';
import {
  ELITE_CHALLENGE_DEFAULT_DURATION_MS,
  ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS,
  ELITE_CHALLENGE_TIE_BREAKER_DURATION_MS,
  evaluateEliteChallengeRound,
  isEliteBidChallengeEligible,
  sanitizeEliteChallengeForViewer,
  shouldTriggerEliteBidChallenge,
  validateEliteOfferSubmission,
} from '../src/shared/elite-bid-challenge';
import {
  buildMiniAuctionPool,
  countActiveMiniAuctionManagers,
  createInitialMiniAuctionStateForRoom,
  createPendingMiniAuctionState,
  getMini2027PlayerById,
  getMiniAuctionLobbyCapacity,
  getOfficialMiniFranchise,
  initializeMiniAuctionState,
  isValidMiniAuctionFranchise,
  processMiniAuctionSale,
  processMiniAuctionUnsold,
  resolveRoomAuctionFormat,
  restoreMiniAuctionState,
  syncParticipantWithMiniFranchise,
  validateMiniAuctionConfiguration,
  validateMiniAuctionTradeSwap,
  executeMiniAuctionTradeSwap,
} from '../src/shared/ipl-2027-mini-backend';
import { computeMiniAuctionEvaluation } from '../src/shared/ipl-2027-mini-evaluation';
import { validateTeamName, deriveTeamShortCode, normalizeTeamName } from '../src/shared/team-validation';
import {
  calculatePlayingXIScore,
  computeAuctionResults,
  computeParticipantMetrics,
} from '../src/shared/scoring';
import {
  persistResults,
  persistRoomSnapshot,
  loadLatestRoomSnapshot,
  loadAllActiveRoomCodes,
  recordBidEvent,
  SerializedRoomState,
} from './db';
import { db, prisma } from '../src/lib/db';
import { Server as SocketIOServer } from 'socket.io';

export const AUCTION_TERMINATED_ERROR = 'AUCTION_TERMINATED';
export const ALL_MANAGERS_EXITED_REASON = 'ALL_MANAGERS_EXITED';
export const ALL_MANAGERS_EXITED_MESSAGE =
  'All franchise managers have exited. This auction has been terminated and all participating managers have been disqualified.';

export interface RoomRecord {
  room_code: string;
  name: string;
  host_session_id: string;
  host_disconnect_time: number | null;
  status?: 'lobby' | 'live' | 'completed' | 'terminated';
  termination_reason?: string | null;
  terminated_at?: number | null;
  terminated_by_system?: boolean;
  is_terminating?: boolean;
  settings: RoomSettings;
  participants: Map<string, Participant>;
  chat_messages: ChatMessage[];
  auction_state: AuctionState;
  pool: Player[];
  unsold_pool: Player[];
  all_completed_bids: {
    player_id: string;
    player: Player;
    bids_count: number;
    final_price: number;
    winner_id: string;
    round_number?: number;
    sequence_number?: number;
    timestamp?: number;
  }[];
  results: AuctionResults | null;
  timer_handle: NodeJS.Timeout | null;
  next_player_handle: NodeJS.Timeout | null;
  announcement_timeout_handle: NodeJS.Timeout | null;
  stage_deadline_handle?: NodeJS.Timeout | null;
  client_announcement_completions: Set<string>;
  is_processing_bid: boolean;
  current_player_passes: Set<string>;
  current_player_bid_count: number;
  is_processing_unsold: boolean;
  closing_warning_bid_key?: string | null;
  auto_paused_reason?: 'server_restart' | 'host_disconnect' | null;

  // New Workflow State Additions
  stage: WorkflowStage;
  pending_trades: Map<string, TradeOffer>;
  completed_trades: TradeTransaction[];
  playing_xi_submissions: Map<string, PlayingXISubmission>;
  commentary_events: CommentaryEvent[];
  mini_auction_state?: MiniAuctionRoomState | null;
  round2_selections: Map<string, Round2FranchiseSelectionEntry>;

  // Elite Bid Challenge (IPL Mega Auction ONLY)
  elite_challenge: EliteBidChallengeServerState | null;
  elite_challenge_triggered_ids: Set<string>;
  elite_challenge_timer_handle: NodeJS.Timeout | null;
  elite_challenge_reveal_handle: NodeJS.Timeout | null;
  is_settling_elite_challenge: boolean;
}

export class RoomManager {
  private rooms: Map<string, RoomRecord> = new Map();
  private io: SocketIOServer;
  private periodicSnapshotHandle: NodeJS.Timeout | null = null;
  private restoringRooms: Set<string> = new Set();
  private snapshotQueue: Map<string, Promise<boolean>> = new Map();

  constructor(io: SocketIOServer) {
    this.io = io;
    this.startPeriodicSnapshotLoop();
  }

  private startPeriodicSnapshotLoop() {
    if (this.periodicSnapshotHandle) clearInterval(this.periodicSnapshotHandle);
    this.periodicSnapshotHandle = setInterval(async () => {
      const now = Date.now();
      for (const room of this.rooms.values()) {
        if (room.stage === 'trading_window' && room.auction_state.phase === 'trading') {
          if (room.auction_state.stage_ends_at && now >= room.auction_state.stage_ends_at) {
            this.concludeTradingWindow(room, 'Trading deadline reached.');
            continue;
          }
        }
        const isActiveTrading =
          room.stage === 'trading_window' &&
          room.auction_state.phase === 'trading' &&
          !room.auction_state.trading_completed;
        if (room.auction_state.phase === 'bidding' || isActiveTrading) {
          await this.saveRoomSnapshot(room.room_code, 'periodic_loop');
        }
      }
    }, 5000);
  }

  private clearRoomTimers(room: RoomRecord): void {
    if (room.timer_handle) {
      clearInterval(room.timer_handle);
      room.timer_handle = null;
    }
    if (room.next_player_handle) {
      clearTimeout(room.next_player_handle);
      room.next_player_handle = null;
    }
    if (room.announcement_timeout_handle) {
      clearTimeout(room.announcement_timeout_handle);
      room.announcement_timeout_handle = null;
    }
    if (room.stage_deadline_handle) {
      clearTimeout(room.stage_deadline_handle);
      room.stage_deadline_handle = null;
    }
    if (room.elite_challenge_timer_handle) {
      clearInterval(room.elite_challenge_timer_handle);
      room.elite_challenge_timer_handle = null;
    }
    if (room.elite_challenge_reveal_handle) {
      clearTimeout(room.elite_challenge_reveal_handle);
      room.elite_challenge_reveal_handle = null;
    }
  }

  public stopPeriodicSnapshotLoop() {
    if (this.periodicSnapshotHandle) {
      clearInterval(this.periodicSnapshotHandle);
      this.periodicSnapshotHandle = null;
    }
  }

  public isRoomRestoring(roomCode: string): boolean {
    return this.restoringRooms.has(roomCode.toUpperCase());
  }

  public getRoom(roomCode: string): RoomRecord | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  public getEligibleBidders(room: RoomRecord): Participant[] {
    const isMini = room.settings?.auction_format === 'IPL_2027_MINI';
    const squadSize = room.settings?.squad_size ?? 15;
    return Array.from(room.participants.values()).filter(p => {
      const hasTeam = Boolean(p.team_name || p.franchise);
      const notSpectator = !p.is_spectator && p.role !== 'spectator';
      const notExited =
        !p.has_exited &&
        p.participation_status !== 'EXITED' &&
        p.participation_status !== 'DISQUALIFIED';
      if (!hasTeam || !notSpectator || !notExited) return false;
      if (isMini && room.mini_auction_state && p.franchise?.id) {
        const fState = room.mini_auction_state.franchises[p.franchise.id.toLowerCase()];
        if (fState && fState.availableSquadSlots !== null) {
          return fState.availableSquadSlots > 0;
        }
      }
      return (p.squad?.length ?? 0) < squadSize;
    });
  }

  public isRoomTerminated(room: RoomRecord | undefined | null): boolean {
    if (!room) return false;
    return (
      room.status === 'terminated' ||
      room.auction_state.phase === 'terminated' ||
      room.auction_state.status === 'terminated'
    );
  }

  private getTerminatedPayload(room: RoomRecord): AuctionTerminatedPayload {
    return {
      roomCode: room.room_code,
      reason: room.termination_reason || room.auction_state.termination_reason || ALL_MANAGERS_EXITED_REASON,
      terminatedAt: room.terminated_at || room.auction_state.terminated_at || Date.now(),
      message: room.auction_state.termination_message || ALL_MANAGERS_EXITED_MESSAGE,
      sportType: room.settings.sport_type,
      participants: Array.from(room.participants.values()),
    };
  }

  private emitTerminatedRejection(room: RoomRecord, sessionId?: string, socketId?: string): void {
    const participant = sessionId ? room.participants.get(sessionId) : undefined;
    const target = socketId || participant?.socket_id || sessionId;
    if (!target) return;
    this.io.to(target).emit('error_message', {
      code: AUCTION_TERMINATED_ERROR,
      message: `${AUCTION_TERMINATED_ERROR}: ${room.auction_state.termination_message || ALL_MANAGERS_EXITED_MESSAGE}`,
    });
  }

  public removeRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const room = this.rooms.get(code);
    if (room) {
      this.clearRoomTimers(room);
    }
    this.rooms.delete(code);
  }

  public createRoom(
    roomCode: string,
    name: string,
    hostSessionId: string,
    hostDisplayName: string,
    sportType: SportType = 'IPL',
    auctionFormat?: AuctionFormat,
    miniConfig?: MiniAuctionRoomConfigInput
  ): RoomRecord {
    const code = roomCode.toUpperCase();
    const resolvedFormat = resolveRoomAuctionFormat({
      roomSportType: sportType,
      settingsSportType: sportType,
      settingsAuctionFormat: auctionFormat,
      roomCode: code,
    });
    const isPkl = resolvedFormat === 'PKL';
    const isMini = resolvedFormat === 'IPL_2027_MINI';
    const baseSettings = isPkl ? DEFAULT_PKL_ROOM_SETTINGS : DEFAULT_ROOM_SETTINGS;

    let miniAuctionState: MiniAuctionRoomState | null = null;
    if (isMini) {
      miniAuctionState = createInitialMiniAuctionStateForRoom(miniConfig);
    }

    const pool = isPkl
      ? ALL_PKL_PLAYERS
      : isMini
        ? buildMiniAuctionPool(miniAuctionState)
        : ALL_PLAYERS;

    const settings: RoomSettings = {
      ...baseSettings,
      selected_player_ids: pool.map(p => p.id),
      sport_type: isPkl ? 'PKL' : 'IPL',
      auction_format: resolvedFormat,
      ...(isMini && miniAuctionState?.rules.maxSquadSize
        ? { squad_size: miniAuctionState.rules.maxSquadSize }
        : {}),
      ...(isMini && miniConfig ? { mini_auction_config: miniConfig } : {}),
    };

    const hostParticipant: Participant = {
      id: hostSessionId,
      room_code: code,
      display_name: hostDisplayName,
      is_host: true,
      is_connected: true,
      has_exited: false,
      exited_at: null,
      participation_status: 'ACTIVE',
      disqualification_reason: null,
      disqualified_at: null,
      is_spectator: false,
      role: 'host',
      last_active: Date.now(),
      franchise: null,
      purse_remaining: settings.purse,
      squad: [],
      has_withdrawn_current: false,
      amount_spent: 0,
      avg_purchase_price: 0,
      spent_by_role: { BAT: 0, BOWL: 0, AR: 0, WK: 0 },
      role_counts: { BAT: 0, BOWL: 0, AR: 0, WK: 0, overseas: 0 },
      squad_shortages: [],
      squad_excesses: [],
    };

    const participants = new Map<string, Participant>();
    participants.set(hostSessionId, hostParticipant);

    const initialAuctionState: AuctionState = {
      room_code: code,
      phase: 'lobby',
      stage: 'lobby',
      round_number: 1,
      round1_completed: false,
      round2_selection_completed: false,
      round2_completed: false,
      trading_started: false,
      trading_completed: false,
      current_player_index: 0,
      current_player: null,
      current_bid: 0,
      current_bidder_id: null,
      timer_seconds: settings.timer_seconds,
      timer_ends_at: 0,
      server_time: Date.now(),
      bids: [],
      withdrawn_participant_ids: [],
      pass_count: 0,
      total_eligible_passers: 0,
      passed_participant_ids: [],
      total_pool_count: settings.selected_player_ids.length,
      remaining_pool_count: settings.selected_player_ids.length,
      sold_count: 0,
      unsold_count: 0,
      is_paused: false,
      status: 'lobby',
      termination_reason: null,
      terminated_at: null,
      terminated_by_system: false,
      termination_message: null,
    };

    const record: RoomRecord = {
      room_code: code,
      name,
      host_session_id: hostSessionId,
      host_disconnect_time: null,
      status: 'lobby',
      termination_reason: null,
      terminated_at: null,
      terminated_by_system: false,
      is_terminating: false,
      settings,
      participants,
      chat_messages: [],
      auction_state: initialAuctionState,
      pool: [],
      unsold_pool: [],
      all_completed_bids: [],
      results: null,
      timer_handle: null,
      next_player_handle: null,
      announcement_timeout_handle: null,
      stage_deadline_handle: null,
      client_announcement_completions: new Set(),
      is_processing_bid: false,
      current_player_passes: new Set(),
      current_player_bid_count: 0,
      is_processing_unsold: false,
      closing_warning_bid_key: null,
      stage: 'lobby',
      pending_trades: new Map(),
      completed_trades: [],
      playing_xi_submissions: new Map(),
      commentary_events: [],
      mini_auction_state: miniAuctionState,
      round2_selections: new Map(),
      elite_challenge: null,
      elite_challenge_triggered_ids: new Set(),
      elite_challenge_timer_handle: null,
      elite_challenge_reveal_handle: null,
      is_settling_elite_challenge: false,
    };

    this.rooms.set(code, record);
    this.addCommentary(record, `Auction room ${code} created. Welcome managers and spectators!`, 'stage');
    return record;
  }

  public joinRoom(
    roomCode: string,
    sessionId: string,
    displayName: string,
    socketId: string,
    isSpectator: boolean = false
  ): RoomRecord | null {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    if (this.isRoomTerminated(room)) {
      const payload = this.getTerminatedPayload(room);
      if (socketId) {
        this.io.to(socketId).emit('auction_terminated', payload);
        this.io.to(socketId).emit('error_message', {
          code: AUCTION_TERMINATED_ERROR,
          message: `${AUCTION_TERMINATED_ERROR}: ${payload.message}`,
        });
      }
      return null;
    }

    const isMini = room.settings.auction_format === 'IPL_2027_MINI';
    let participant = room.participants.get(sessionId);
    let shouldAutoResumeOnHostReconnect = false;
    if (participant) {
      if (
        isMini &&
        room.auction_state.phase === 'lobby' &&
        (participant.has_exited || participant.participation_status === 'EXITED') &&
        !isSpectator &&
        countActiveMiniAuctionManagers(room.participants.values()) >= MAX_MINI_AUCTION_MANAGERS
      ) {
        if (socketId) {
          this.io.to(socketId).emit('error_message', {
            code: 'ROOM_FULL',
            message: `IPL 2027 Mini Auction is full (${MAX_MINI_AUCTION_MANAGERS}/${MAX_MINI_AUCTION_MANAGERS} managers). All 10 official franchise slots are occupied.`,
          });
        }
        return null;
      }
      participant.is_connected = true;
      participant.socket_id = socketId;
      participant.last_active = Date.now();
      participant.has_exited = false;
      participant.exited_at = null;
      participant.participation_status = 'ACTIVE';
      if (participant.display_name !== displayName && displayName.trim().length > 0) {
        participant.display_name = displayName;
      }
      if (participant.id === room.host_session_id) {
        room.host_disconnect_time = null;
        if (room.auction_state.is_paused && room.auto_paused_reason) {
          shouldAutoResumeOnHostReconnect = true;
        }
      }
    } else {
      if (isMini && !isSpectator && countActiveMiniAuctionManagers(room.participants.values()) >= MAX_MINI_AUCTION_MANAGERS) {
        if (socketId) {
          this.io.to(socketId).emit('error_message', {
            code: 'ROOM_FULL',
            message: `IPL 2027 Mini Auction is full (${MAX_MINI_AUCTION_MANAGERS}/${MAX_MINI_AUCTION_MANAGERS} managers). All 10 official franchise slots are occupied.`,
          });
        }
        return null;
      }
      if (room.participants.size >= MAX_ROOM_PARTICIPANTS) {
        return null;
      }
      const isHost = room.participants.size === 0;
      participant = {
        id: sessionId,
        socket_id: socketId,
        room_code: room.room_code,
        display_name: displayName || `Manager ${room.participants.size + 1}`,
        is_host: isHost,
        is_connected: true,
        has_exited: false,
        exited_at: null,
        participation_status: 'ACTIVE',
        disqualification_reason: null,
        disqualified_at: null,
        is_spectator: isSpectator && !isHost,
        role: isHost ? 'host' : isSpectator ? 'spectator' : 'manager',
        last_active: Date.now(),
        franchise: null,
        purse_remaining: room.settings.purse,
        squad: [],
        has_withdrawn_current: false,
        amount_spent: 0,
        avg_purchase_price: 0,
        spent_by_role: { BAT: 0, BOWL: 0, AR: 0, WK: 0 },
        role_counts: { BAT: 0, BOWL: 0, AR: 0, WK: 0, overseas: 0 },
        squad_shortages: [],
        squad_excesses: [],
      };
      if (participant.is_host) {
        room.host_session_id = sessionId;
      }
      room.participants.set(sessionId, participant);
    }

    if (room.settings.auction_format === 'IPL_2027_MINI' && room.mini_auction_state && participant.franchise?.id) {
      syncParticipantWithMiniFranchise(participant, room.mini_auction_state);
    }

    // Persist participant join in MySQL database
    db.roomParticipant.upsert({
      where: {
        room_code_session_id: {
          room_code: room.room_code,
          session_id: sessionId,
        },
      },
      create: {
        room_code: room.room_code,
        session_id: sessionId,
        display_name: participant.display_name,
        franchise_id: participant.franchise?.id || null,
        franchise_name: participant.franchise?.name || null,
        franchise_code: participant.franchise?.short_code || null,
        franchise_color: participant.franchise?.color || null,
        is_host: participant.is_host,
        is_spectator: participant.is_spectator,
        participation_status: 'ACTIVE',
      },
      update: {
        display_name: participant.display_name,
        is_spectator: participant.is_spectator,
        participation_status: 'ACTIVE',
        exited_at: null,
      },
    }).catch(() => { });

    this.refreshParticipantMetrics(room);
    if (room.auction_state.phase === 'bidding' || room.auction_state.phase === 'announcing') {
      room.auction_state.total_eligible_passers = this.getEligibleBidders(room).length;
    }

    if (shouldAutoResumeOnHostReconnect) {
      this.resumeAuction(room.room_code, room.host_session_id);
      return room;
    }

    // Watchdog check: If room is in unsold or sold phase with no scheduled next player and unpaused, auto-schedule next player
    if (
      (room.auction_state.phase === 'unsold' || room.auction_state.phase === 'sold') &&
      !room.next_player_handle &&
      !room.auction_state.is_paused
    ) {
      this.scheduleNextPlayer(room, 2000);
    } else if (
      room.auction_state.phase === 'bidding' &&
      !room.auction_state.is_paused &&
      !room.timer_handle
    ) {
      if (!room.auction_state.timer_ends_at || room.auction_state.timer_ends_at <= Date.now()) {
        room.auction_state.timer_ends_at = Date.now() + room.settings.timer_seconds * 1000;
      }
      this.startTimerLoop(room);
    } else if (
      room.auction_state.phase === 'announcing' &&
      !room.auction_state.is_paused &&
      !room.announcement_timeout_handle
    ) {
      const remainingAnnounceMs = Math.max(
        1200,
        (room.auction_state.announcement_ends_at || 0) - Date.now()
      );
      room.announcement_timeout_handle = setTimeout(() => {
        this.startBiddingPhase(room);
      }, remainingAnnounceMs);
    }

    this.broadcastState(room);
    return room;
  }

  public setSpectatorMode(roomCode: string, sessionId: string, isSpectator: boolean): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.is_host) return false;

    if (
      room.settings.auction_format === 'IPL_2027_MINI' &&
      !isSpectator &&
      participant.is_spectator &&
      countActiveMiniAuctionManagers(room.participants.values()) >= MAX_MINI_AUCTION_MANAGERS
    ) {
      this.io.to(participant.socket_id || sessionId).emit('error_message', {
        code: 'ROOM_FULL',
        message: `IPL 2027 Mini Auction is full (${MAX_MINI_AUCTION_MANAGERS}/${MAX_MINI_AUCTION_MANAGERS} managers). Cannot switch from spectator while all slots are occupied.`,
      });
      return false;
    }

    participant.is_spectator = isSpectator;
    participant.role = isSpectator ? 'spectator' : 'manager';
    if (isSpectator) {
      participant.franchise = null;
      participant.team_name = '';
      participant.team_name_normalized = '';
      participant.team_short_code = '';
    }

    this.refreshParticipantMetrics(room);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public handleDisconnect(socketId: string) {
    for (const room of this.rooms.values()) {
      for (const p of room.participants.values()) {
        if (p.socket_id === socketId) {
          p.is_connected = false;
          p.last_active = Date.now();
          if (p.id === room.host_session_id) {
            room.host_disconnect_time = Date.now();
          }
          this.broadcastState(room);
          break;
        }
      }
    }
  }

  public pickFranchise(roomCode: string, sessionId: string, franchise: FranchiseIdentity): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }

    // Lock franchise selection once the auction starts
    if (room.auction_state.phase !== 'lobby') {
      return false;
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.is_spectator) return false;

    let normalizedFranchise = franchise;
    if (room.settings.auction_format === 'IPL_2027_MINI') {
      const official = getOfficialMiniFranchise(franchise?.id || franchise?.short_code);
      if (!official) {
        this.io.to(participant.socket_id || sessionId).emit('error_message', {
          message: 'IPL 2027 Mini Auction requires selecting one of the 10 official IPL franchises.',
        });
        return false;
      }

      // Enforce one-franchise lock per manager in Mini Auction
      if (participant.franchise && isValidMiniAuctionFranchise(participant.franchise.id || participant.franchise.short_code)) {
        const currentOfficial = getOfficialMiniFranchise(participant.franchise.id || participant.franchise.short_code);
        if (currentOfficial && currentOfficial.franchiseId === official.franchiseId) {
          return true;
        }
        this.io.to(participant.socket_id || sessionId).emit('error_message', {
          code: 'FRANCHISE_LOCKED',
          message: `Your franchise is already locked (${currentOfficial?.shortCode || participant.franchise.short_code}). Switching franchises is disabled in IPL 2027 Mini Auction.`,
        });
        return false;
      }

      normalizedFranchise = {
        id: official.franchiseId,
        name: official.name,
        short_code: official.shortCode,
        color: official.color,
      };
    }

    // Prevent duplicate franchise selection within the same room
    for (const [id, p] of room.participants.entries()) {
      if (id !== sessionId && p.franchise && !p.is_spectator && !p.has_exited && p.participation_status !== 'EXITED') {
        if (
          p.franchise.id?.toLowerCase() === normalizedFranchise.id?.toLowerCase() ||
          p.franchise.color.toLowerCase() === normalizedFranchise.color.toLowerCase() ||
          p.franchise.short_code.toUpperCase() === normalizedFranchise.short_code.toUpperCase()
        ) {
          return false;
        }
      }
    }

    participant.franchise = normalizedFranchise;
    participant.team_name = normalizedFranchise.name;
    participant.team_name_normalized = normalizeTeamName(normalizedFranchise.name);
    participant.team_short_code = normalizedFranchise.short_code;
    participant.team_color = normalizedFranchise.color;

    if (room.settings.auction_format === 'IPL_2027_MINI' && room.mini_auction_state) {
      syncParticipantWithMiniFranchise(participant, room.mini_auction_state);
    }

    this.refreshParticipantMetrics(room);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'franchise_picked').catch(() => { });

    // Synchronize & persist franchise selection in MySQL
    db.roomParticipant.upsert({
      where: {
        room_code_session_id: {
          room_code: room.room_code,
          session_id: sessionId,
        },
      },
      create: {
        room_code: room.room_code,
        session_id: sessionId,
        display_name: participant.display_name,
        team_name: normalizedFranchise.name,
        team_name_normalized: normalizeTeamName(normalizedFranchise.name),
        team_short_code: normalizedFranchise.short_code,
        team_color: normalizedFranchise.color,
        franchise_id: normalizedFranchise.id,
        franchise_name: normalizedFranchise.name,
        franchise_code: normalizedFranchise.short_code,
        franchise_color: normalizedFranchise.color,
        is_host: participant.is_host,
        is_spectator: false,
      },
      update: {
        team_name: normalizedFranchise.name,
        team_name_normalized: normalizeTeamName(normalizedFranchise.name),
        team_short_code: normalizedFranchise.short_code,
        team_color: normalizedFranchise.color,
        franchise_id: normalizedFranchise.id,
        franchise_name: normalizedFranchise.name,
        franchise_code: normalizedFranchise.short_code,
        franchise_color: normalizedFranchise.color,
        is_spectator: false,
      },
    }).catch(() => { });

    return true;
  }

  public setTeamName(
    roomCode: string,
    sessionId: string,
    teamName: string,
    teamColor?: string
  ): { success: boolean; reason?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, reason: 'Room not found.' };
    if (this.isRoomTerminated(room)) {
      return { success: false, reason: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }

    if (room.auction_state.phase !== 'lobby') {
      return { success: false, reason: 'Team name is locked once the auction starts.' };
    }

    if (room.settings.auction_format === 'IPL_2027_MINI') {
      return {
        success: false,
        reason: 'Custom team names are disabled in IPL 2027 Mini Auction. Please select one of the 10 official IPL franchises.',
      };
    }

    const participant = room.participants.get(sessionId);
    if (!participant) return { success: false, reason: 'Participant not found.' };
    if (participant.is_spectator) return { success: false, reason: 'Spectators cannot set a team name.' };

    const existingNames = Array.from(room.participants.values())
      .filter(p => p.id !== sessionId && (p.team_name || p.franchise?.name))
      .map(p => (p.team_name || p.franchise!.name));

    const currentName = participant.team_name || participant.franchise?.name || null;
    const validation = validateTeamName(teamName, existingNames, currentName);
    if (!validation.valid) {
      return { success: false, reason: validation.reason };
    }

    const trimmed = teamName.trim().replace(/\s+/g, ' ');
    const shortCode = validation.shortCode || deriveTeamShortCode(trimmed);
    const color = teamColor || participant.team_color || participant.franchise?.color || '#F9CD05';

    participant.team_name = trimmed;
    participant.team_name_normalized = validation.normalized;
    participant.team_short_code = shortCode;
    participant.team_color = color;

    // Assign to franchise object for backwards compatibility across all views
    participant.franchise = {
      id: `custom_${sessionId}`,
      name: trimmed,
      short_code: shortCode,
      color,
    };

    this.refreshParticipantMetrics(room);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'team_name_set').catch(() => { });

    db.roomParticipant.upsert({
      where: {
        room_code_session_id: {
          room_code: room.room_code.toUpperCase(),
          session_id: sessionId,
        },
      },
      create: {
        room_code: room.room_code.toUpperCase(),
        session_id: sessionId,
        display_name: participant.display_name,
        team_name: trimmed,
        team_name_normalized: validation.normalized,
        team_short_code: shortCode,
        team_color: color,
        franchise_id: `custom_${sessionId}`,
        franchise_name: trimmed,
        franchise_code: shortCode,
        franchise_color: color,
        is_host: participant.is_host,
        is_spectator: false,
      },
      update: {
        team_name: trimmed,
        team_name_normalized: validation.normalized,
        team_short_code: shortCode,
        team_color: color,
        franchise_id: `custom_${sessionId}`,
        franchise_name: trimmed,
        franchise_code: shortCode,
        franchise_color: color,
        display_name: participant.display_name,
      },
    }).catch(() => { });

    this.io.to(room.room_code).emit('team_name_updated', {
      session_id: sessionId,
      team_name: trimmed,
      team_short_code: shortCode,
      team_color: color,
    });

    return { success: true };
  }

  public updateSettings(roomCode: string, sessionId: string, newSettings: Partial<RoomSettings>): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== sessionId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }
    if (room.auction_state.phase !== 'lobby') return false;

    const isMini = room.settings.auction_format === 'IPL_2027_MINI';
    if (isMini && newSettings.mini_auction_config) {
      const initRes = initializeMiniAuctionState(newSettings.mini_auction_config);
      if (!initRes.success || !initRes.state) {
        this.io.to(room.room_code).emit('error_message', {
          message: initRes.errors?.[0] || 'Invalid IPL 2027 Mini Auction configuration.',
        });
        return false;
      }
      room.mini_auction_state = initRes.state;
      const miniPool = buildMiniAuctionPool(
        room.mini_auction_state,
        newSettings.selected_player_ids ?? room.settings.selected_player_ids
      );
      room.settings = {
        ...room.settings,
        ...newSettings,
        sport_type: 'IPL',
        auction_format: 'IPL_2027_MINI',
        squad_size: room.mini_auction_state.rules.maxSquadSize ?? room.settings.squad_size,
        selected_player_ids: miniPool.map(p => p.id),
      };
      for (const p of room.participants.values()) {
        syncParticipantWithMiniFranchise(p, room.mini_auction_state);
      }
      this.refreshParticipantMetrics(room);
    } else {
      room.settings = {
        ...room.settings,
        ...newSettings,
        ...(isMini ? { sport_type: 'IPL' as SportType, auction_format: 'IPL_2027_MINI' as AuctionFormat } : {}),
      };

      if (newSettings.purse && !isMini) {
        for (const p of room.participants.values()) {
          p.purse_remaining = newSettings.purse;
        }
      }
    }

    room.auction_state.timer_seconds = room.settings.timer_seconds;
    room.auction_state.total_pool_count = room.settings.selected_player_ids.length;
    room.auction_state.remaining_pool_count = room.settings.selected_player_ids.length;

    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public addCommentary(room: RoomRecord, text: string, type: CommentaryEvent['type']) {
    const event: CommentaryEvent = {
      id: `comm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      room_code: room.room_code,
      text,
      type,
      timestamp: Date.now(),
    };
    room.commentary_events.push(event);
    if (room.commentary_events.length > 50) {
      room.commentary_events.shift();
    }
    this.io.to(room.room_code).emit('commentary_broadcast', event);

    // Persist commentary event to database
    db.commentaryLog.create({
      data: {
        room_code: room.room_code,
        text,
        event_type: type,
      },
    }).catch(() => { });
  }

  public refreshParticipantMetrics(room: RoomRecord) {
    for (const p of room.participants.values()) {
      if (p.franchise) {
        const metrics = computeParticipantMetrics(p, room.settings);
        p.amount_spent = metrics.amount_spent;
        p.avg_purchase_price = metrics.avg_purchase_price;
        p.spent_by_role = metrics.spent_by_role;
        p.role_counts = metrics.role_counts;
        p.squad_shortages = metrics.squad_shortages;
        p.squad_excesses = metrics.squad_excesses;
      }
    }
  }

  public startAuction(roomCode: string, sessionId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== sessionId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }
    if (room.auction_state.phase !== 'lobby') return false;

    const isMini = room.settings.auction_format === 'IPL_2027_MINI';
    let selectedPlayers: Player[];

    if (isMini) {
      const hostParticipant = room.participants.get(sessionId);
      const activeParticipants = Array.from(room.participants.values()).filter(
        p => !p.is_spectator && (p.franchise !== null || Boolean(p.team_name))
      );

      if (!hostParticipant?.franchise || !isValidMiniAuctionFranchise(hostParticipant.franchise.id)) {
        this.io.to(room.room_code).emit('error_message', {
          message: 'Host must select one of the 10 official IPL franchises to start the Mini Auction.',
        });
        return false;
      }

      const requiredManagers = getRequiredMiniAuctionManagers(room.mini_auction_state);
      if (activeParticipants.length < requiredManagers) {
        this.io.to(room.room_code).emit('error_message', {
          message: `All ${requiredManagers} official IPL franchises must be claimed to start the Mini Auction (${activeParticipants.length}/${MAX_MINI_AUCTION_MANAGERS} ready).`,
        });
        return false;
      }

      const activeFranchiseIds: string[] = [];
      for (const p of activeParticipants) {
        const fId = p.franchise?.id?.toLowerCase() || '';
        if (!fId || fId.startsWith('custom_') || !isValidMiniAuctionFranchise(fId)) {
          this.io.to(room.room_code).emit('error_message', {
            message: `Participant ${p.display_name} does not hold a valid official IPL franchise.`,
          });
          return false;
        }
        activeFranchiseIds.push(fId);
      }

      const configCheck = validateMiniAuctionConfiguration(room.mini_auction_state, activeFranchiseIds);
      if (!configCheck.valid || !room.mini_auction_state) {
        this.io.to(room.room_code).emit('error_message', {
          message: configCheck.errors[0] || 'IPL 2027 Mini Auction configuration is incomplete.',
        });
        return false;
      }

      selectedPlayers = buildMiniAuctionPool(room.mini_auction_state, room.settings.selected_player_ids);
      const totalAvailableSlots = activeFranchiseIds.reduce((sum, fId) => {
        const fState = room.mini_auction_state!.franchises[fId];
        return sum + Math.max(0, fState?.availableSquadSlots ?? room.settings.squad_size);
      }, 0);

      if (selectedPlayers.length === 0 || (totalAvailableSlots > 0 && selectedPlayers.length < Math.min(totalAvailableSlots, activeFranchiseIds.length))) {
        this.io.to(room.room_code).emit('error_message', {
          message: `Mini Auction pool has insufficient available players (${selectedPlayers.length}).`,
        });
        return false;
      }

      for (const p of room.participants.values()) {
        syncParticipantWithMiniFranchise(p, room.mini_auction_state);
      }
      this.refreshParticipantMetrics(room);

      if (room.settings.order_type !== 'auction_list') {
        this.sortPool(selectedPlayers, room.settings.order_type, 'IPL');
      }
    } else {
      const sourcePool = room.settings.sport_type === 'PKL' ? ALL_PKL_PLAYERS : ALL_PLAYERS;
      const hostParticipant = room.participants.get(sessionId);
      const startValidation = validateAuctionStart(
        hostParticipant,
        Array.from(room.participants.values()),
        room.settings,
        sourcePool.length
      );

      if (!startValidation.valid) {
        this.io.to(room.room_code).emit('error_message', {
          message: startValidation.reason || 'Cannot start auction.',
        });
        return false;
      }

      const selectedIds = new Set(room.settings.selected_player_ids);
      selectedPlayers = sourcePool.filter(p => selectedIds.has(p.id));
      if (selectedPlayers.length === 0) {
        selectedPlayers = [...sourcePool];
      }

      this.sortPool(selectedPlayers, room.settings.order_type, room.settings.sport_type);
    }

    room.pool = selectedPlayers;
    room.unsold_pool = [];
    room.round2_selections.clear();
    room.status = 'live';
    room.auction_state.status = 'live';
    room.auction_state.total_pool_count = room.pool.length;
    room.auction_state.remaining_pool_count = room.pool.length;
    room.auction_state.phase = 'starting';
    room.auction_state.stage = 'main_auction';
    room.stage = 'main_auction';
    room.auction_state.auction_started_at = room.auction_state.auction_started_at || Date.now();
    room.auction_state.round_number = 1;
    room.auction_state.round1_completed = false;
    room.auction_state.round2_selection_completed = false;
    room.auction_state.round2_completed = false;
    room.auction_state.trading_started = false;
    room.auction_state.trading_completed = false;
    room.auction_state.stage_ends_at = undefined;
    room.auction_state.stage_duration_seconds = undefined;
    room.auction_state.current_player_index = -1;

    db.room.updateMany({
      where: { room_code: room.room_code },
      data: { status: 'live' },
    }).catch(() => { });

    this.addCommentary(room, `🚀 LIVE MAIN AUCTION has officially begun! ${room.pool.length} players on the board.`, 'stage');
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'auction_started').catch(() => { });

    this.scheduleNextPlayer(room, 2500);

    return true;
  }

  private scheduleNextPlayer(room: RoomRecord, delayMs: number) {
    if (room.next_player_handle) {
      clearTimeout(room.next_player_handle);
      room.next_player_handle = null;
    }
    if (
      this.isRoomTerminated(room) ||
      room.auction_state.phase === 'completed' ||
      room.stage === 'championship_recap'
    ) {
      return;
    }
    room.next_player_handle = setTimeout(() => {
      room.next_player_handle = null;
      this.nextPlayer(room);
    }, delayMs);
  }

  private sortPool(pool: Player[], orderType: OrderType, sportType: SportType = 'IPL') {
    if (orderType === 'auction_list') {
      return;
    } else if (orderType === 'role') {
      // Authoritative Category Sequence:
      // IPL: 1. BATTERS -> 2. BOWLERS -> 3. ALL-ROUNDERS -> 4. WICKET KEEPERS
      // PKL: 1. RAIDERS -> 2. DEFENDERS -> 3. ALL-ROUNDERS
      // Unbiased Fisher-Yates shuffle within each category across all franchises.
      const sequenced = generateCategoryWiseSequence(pool, sportType);
      pool.splice(0, pool.length, ...sequenced);
    } else if (orderType === 'base_price') {
      pool.sort((a, b) => b.base_price - a.base_price);
    } else {
      const shuffled = fisherYatesShuffle(pool);
      pool.splice(0, pool.length, ...shuffled);
    }
  }

  private isMiniAuctionRoom(room: RoomRecord): boolean {
    return room.settings?.auction_format === 'IPL_2027_MINI';
  }

  public getParticipatingFranchises(room: RoomRecord): Participant[] {
    return Array.from(room.participants.values()).filter(
      p =>
        !p.is_spectator &&
        p.role !== 'spectator' &&
        !p.has_exited &&
        p.participation_status !== 'EXITED' &&
        p.participation_status !== 'DISQUALIFIED' &&
        Boolean(p.franchise)
    );
  }

  public getEligibleRound2UnsoldPlayers(room: RoomRecord): Player[] {
    const soldIds = new Set<string>(room.mini_auction_state?.soldPlayerIds || []);
    const retainedIds = new Set<string>(room.mini_auction_state?.retainedPlayerIds || []);

    for (const p of room.participants.values()) {
      for (const s of p.squad || []) {
        if (s.player_id) {
          if (s.is_retained) retainedIds.add(s.player_id);
          else soldIds.add(s.player_id);
        }
      }
    }

    const seen = new Set<string>();
    const eligible: Player[] = [];
    for (const player of room.unsold_pool) {
      if (!player?.id || seen.has(player.id)) continue;
      if (soldIds.has(player.id) || retainedIds.has(player.id)) continue;
      seen.add(player.id);
      eligible.push(player);
    }
    return eligible;
  }

  public buildRound2SelectionSummary(room: RoomRecord): Round2SelectionSummary {
    const eligibleUnsoldPlayers = this.getEligibleRound2UnsoldPlayers(room);
    const eligibleIdSet = new Set(eligibleUnsoldPlayers.map(p => p.id));
    const participating = this.getParticipatingFranchises(room);

    const selections: Round2FranchiseSelectionEntry[] = participating.map(p => {
      const f = p.franchise!;
      const fKey = f.id.toLowerCase();
      const stored = room.round2_selections.get(fKey);
      const validIds: string[] = [];
      const seen = new Set<string>();
      for (const pid of stored?.selected_player_ids || []) {
        if (eligibleIdSet.has(pid) && !seen.has(pid)) {
          seen.add(pid);
          validIds.push(pid);
        }
      }
      return {
        participant_id: p.id,
        franchise_id: fKey,
        franchise_name: f.name,
        franchise_short_code: f.short_code,
        franchise_color: f.color,
        manager_name: p.display_name,
        selected_player_ids: validIds,
        selected_count: validIds.length,
        is_confirmed: Boolean(stored?.is_confirmed),
        confirmed_at: stored?.confirmed_at ?? null,
      };
    });

    const pendingFranchises = selections
      .filter(s => !s.is_confirmed)
      .map(s => ({
        participant_id: s.participant_id,
        franchise_id: s.franchise_id,
        franchise_name: s.franchise_name,
        franchise_short_code: s.franchise_short_code,
        manager_name: s.manager_name,
      }));

    const nominatedSet = new Set<string>();
    let totalNominations = 0;
    for (const sel of selections) {
      totalNominations += sel.selected_count;
      for (const pid of sel.selected_player_ids) {
        nominatedSet.add(pid);
      }
    }

    const uniqueSelectedPlayerIds = eligibleUnsoldPlayers
      .filter(p => nominatedSet.has(p.id))
      .map(p => p.id);

    const confirmedCount = selections.length - pendingFranchises.length;
    const allConfirmed = selections.length > 0 && pendingFranchises.length === 0;
    const totalUniquePlayers = uniqueSelectedPlayerIds.length;

    return {
      is_open: room.stage === 'round2_selection' && room.auction_state.phase === 'round2_selection',
      eligible_unsold_players: eligibleUnsoldPlayers,
      selections,
      total_participating_franchises: selections.length,
      confirmed_count: confirmedCount,
      pending_count: pendingFranchises.length,
      pending_franchises: pendingFranchises,
      total_nominations: totalNominations,
      total_unique_players: totalUniquePlayers,
      unique_selected_player_ids: uniqueSelectedPlayerIds,
      all_confirmed: allConfirmed,
      can_start_round2: allConfirmed && totalUniquePlayers > 0,
      all_zero_selected: allConfirmed && totalUniquePlayers === 0,
    };
  }

  private openRound2Selection(room: RoomRecord): void {
    const participating = this.getParticipatingFranchises(room);
    for (const p of participating) {
      const f = p.franchise!;
      const fKey = f.id.toLowerCase();
      if (!room.round2_selections.has(fKey)) {
        room.round2_selections.set(fKey, {
          participant_id: p.id,
          franchise_id: fKey,
          franchise_name: f.name,
          franchise_short_code: f.short_code,
          franchise_color: f.color,
          manager_name: p.display_name,
          selected_player_ids: [],
          selected_count: 0,
          is_confirmed: false,
          confirmed_at: null,
        });
      }
    }

    room.stage = 'round2_selection';
    room.auction_state.stage = 'round2_selection';
    room.auction_state.phase = 'round2_selection';
    room.auction_state.round_number = 2;
    room.auction_state.round1_completed = true;
    room.auction_state.round2_selection_completed = false;
    room.auction_state.round2_completed = false;
    room.auction_state.current_player = null;
    room.auction_state.current_player_index = -1;
    room.auction_state.total_pool_count = 0;
    room.auction_state.remaining_pool_count = 0;
    room.auction_state.bids = [];
    room.auction_state.current_bid = 0;
    room.auction_state.current_bidder_id = null;

    const summary = this.buildRound2SelectionSummary(room);
    this.addCommentary(
      room,
      `📋 ROUND 1 COMPLETE! Round 2 Franchise Player Selection is open (${summary.eligible_unsold_players.length} unsold players eligible).`,
      'stage'
    );
    this.io.to(room.room_code).emit('stage_transitioned', {
      stage: 'round2_selection',
      auction_state: this.getPublicState(room),
    });
    this.io.to(room.room_code).emit('round2_selection_updated', summary);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'round2_selection_opened').catch(() => { });
  }

  public updateRound2Selection(
    roomCode: string,
    sessionId: string,
    playerIds: string[]
  ): { success: boolean; error?: string; summary?: Round2SelectionSummary } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found.' };
    if (this.isRoomTerminated(room)) {
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (!this.isMiniAuctionRoom(room)) {
      return { success: false, error: 'Round 2 franchise player selection is only enabled for IPL 2027 Mini Auction.' };
    }
    if (room.stage !== 'round2_selection' || room.auction_state.phase !== 'round2_selection') {
      return { success: false, error: 'Round 2 player selection phase is not currently active.' };
    }

    const participant = room.participants.get(sessionId);
    if (
      !participant ||
      participant.is_spectator ||
      participant.role === 'spectator' ||
      participant.has_exited ||
      participant.participation_status === 'EXITED' ||
      participant.participation_status === 'DISQUALIFIED' ||
      !participant.franchise
    ) {
      return { success: false, error: 'Only active participating franchises can select Round 2 players.' };
    }

    const fKey = participant.franchise.id.toLowerCase();
    const existing = room.round2_selections.get(fKey);
    if (existing?.is_confirmed) {
      return { success: false, error: 'Your Round 2 selection is confirmed and locked.' };
    }

    if (!Array.isArray(playerIds)) {
      return { success: false, error: 'Invalid player selection payload.' };
    }

    const eligiblePlayers = this.getEligibleRound2UnsoldPlayers(room);
    const eligibleIdSet = new Set(eligiblePlayers.map(p => p.id));
    const uniqueValidIds: string[] = [];
    const seen = new Set<string>();

    for (const rawId of playerIds) {
      if (typeof rawId !== 'string') {
        return { success: false, error: 'Invalid player identifier in selection.' };
      }
      if (!eligibleIdSet.has(rawId)) {
        return { success: false, error: `Player ${rawId} is not an eligible unsold player from Round 1.` };
      }
      if (!seen.has(rawId)) {
        seen.add(rawId);
        uniqueValidIds.push(rawId);
      }
    }

    const entry: Round2FranchiseSelectionEntry = {
      participant_id: participant.id,
      franchise_id: fKey,
      franchise_name: participant.franchise.name,
      franchise_short_code: participant.franchise.short_code,
      franchise_color: participant.franchise.color,
      manager_name: participant.display_name,
      selected_player_ids: uniqueValidIds,
      selected_count: uniqueValidIds.length,
      is_confirmed: false,
      confirmed_at: null,
    };

    room.round2_selections.set(fKey, entry);

    db.round2FranchiseSelection.upsert({
      where: {
        room_code_franchise_id: {
          room_code: room.room_code,
          franchise_id: fKey,
        },
      },
      create: {
        room_code: room.room_code,
        participant_id: participant.id,
        franchise_id: fKey,
        franchise_name: participant.franchise.name,
        franchise_code: participant.franchise.short_code,
        selected_player_ids: uniqueValidIds,
        selected_count: uniqueValidIds.length,
        is_confirmed: false,
        confirmed_at: null,
      },
      update: {
        participant_id: participant.id,
        franchise_name: participant.franchise.name,
        franchise_code: participant.franchise.short_code,
        selected_player_ids: uniqueValidIds,
        selected_count: uniqueValidIds.length,
        is_confirmed: false,
        confirmed_at: null,
      },
    }).catch(() => { });

    const summary = this.buildRound2SelectionSummary(room);
    this.io.to(room.room_code).emit('round2_selection_updated', summary);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'round2_selection_updated').catch(() => { });

    return { success: true, summary };
  }

  public async confirmRound2Selection(
    roomCode: string,
    sessionId: string,
    playerIds?: string[]
  ): Promise<{ success: boolean; error?: string; summary?: Round2SelectionSummary }> {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found.' };
    if (this.isRoomTerminated(room)) {
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (!this.isMiniAuctionRoom(room)) {
      return { success: false, error: 'Round 2 franchise player selection is only enabled for IPL 2027 Mini Auction.' };
    }
    if (room.stage !== 'round2_selection' || room.auction_state.phase !== 'round2_selection') {
      return { success: false, error: 'Round 2 player selection phase is not currently active.' };
    }

    const participant = room.participants.get(sessionId);
    if (
      !participant ||
      participant.is_spectator ||
      participant.role === 'spectator' ||
      participant.has_exited ||
      participant.participation_status === 'EXITED' ||
      participant.participation_status === 'DISQUALIFIED' ||
      !participant.franchise
    ) {
      return { success: false, error: 'Only active participating franchises can confirm Round 2 selections.' };
    }

    const fKey = participant.franchise.id.toLowerCase();
    const existing = room.round2_selections.get(fKey);
    if (existing?.is_confirmed) {
      return { success: false, error: 'Your Round 2 selection is already confirmed and locked.' };
    }

    const eligiblePlayers = this.getEligibleRound2UnsoldPlayers(room);
    const eligibleIdSet = new Set(eligiblePlayers.map(p => p.id));
    const sourceIds = playerIds !== undefined ? playerIds : (existing?.selected_player_ids || []);
    if (!Array.isArray(sourceIds)) {
      return { success: false, error: 'Invalid player selection payload.' };
    }

    const uniqueValidIds: string[] = [];
    const seen = new Set<string>();
    for (const rawId of sourceIds) {
      if (typeof rawId !== 'string' || !eligibleIdSet.has(rawId)) {
        return { success: false, error: `Player ${String(rawId)} is not an eligible unsold player from Round 1.` };
      }
      if (!seen.has(rawId)) {
        seen.add(rawId);
        uniqueValidIds.push(rawId);
      }
    }

    const confirmedAt = Date.now();
    const entry: Round2FranchiseSelectionEntry = {
      participant_id: participant.id,
      franchise_id: fKey,
      franchise_name: participant.franchise.name,
      franchise_short_code: participant.franchise.short_code,
      franchise_color: participant.franchise.color,
      manager_name: participant.display_name,
      selected_player_ids: uniqueValidIds,
      selected_count: uniqueValidIds.length,
      is_confirmed: true,
      confirmed_at: confirmedAt,
    };

    room.round2_selections.set(fKey, entry);

    const summary = this.buildRound2SelectionSummary(room);
    this.addCommentary(
      room,
      `✅ ${participant.franchise.short_code} confirmed Round 2 selection (${uniqueValidIds.length} player${uniqueValidIds.length === 1 ? '' : 's'}).`,
      'stage'
    );

    // Ensure parent rooms row & updated snapshot exist before writing FK-constrained round2_franchise_selections row
    await this.saveRoomSnapshot(room.room_code, 'round2_selection_confirmed').catch(() => false);

    try {
      await db.round2FranchiseSelection.upsert({
        where: {
          room_code_franchise_id: {
            room_code: room.room_code,
            franchise_id: fKey,
          },
        },
        create: {
          room_code: room.room_code,
          participant_id: participant.id,
          franchise_id: fKey,
          franchise_name: participant.franchise.name,
          franchise_code: participant.franchise.short_code,
          selected_player_ids: uniqueValidIds,
          selected_count: uniqueValidIds.length,
          is_confirmed: true,
          confirmed_at: new Date(confirmedAt),
        },
        update: {
          participant_id: participant.id,
          franchise_name: participant.franchise.name,
          franchise_code: participant.franchise.short_code,
          selected_player_ids: uniqueValidIds,
          selected_count: uniqueValidIds.length,
          is_confirmed: true,
          confirmed_at: new Date(confirmedAt),
        },
      });
    } catch {
      // Snapshot persistence above ensures resilience even if optional DB row write fails in isolated tests
    }

    this.io.to(room.room_code).emit('round2_selection_updated', summary);
    this.broadcastState(room);

    return { success: true, summary };
  }

  public startRound2AcceleratedAuction(
    roomCode: string,
    hostSessionId: string,
    orderType?: OrderType
  ): { success: boolean; error?: string; playerCount?: number } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found.' };
    if (room.host_session_id !== hostSessionId) {
      return { success: false, error: 'Only the host can start Round 2.' };
    }
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, hostSessionId);
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (!this.isMiniAuctionRoom(room)) {
      return { success: false, error: 'Use unsold_pool_configure for non-Mini formats.' };
    }
    if (room.stage !== 'round2_selection' || room.auction_state.phase !== 'round2_selection') {
      return { success: false, error: 'Round 2 can only start after Round 2 Player Selection opens.' };
    }

    const summary = this.buildRound2SelectionSummary(room);
    if (!summary.all_confirmed) {
      const pendingCodes = summary.pending_franchises.map(f => f.franchise_short_code).join(', ');
      return {
        success: false,
        error: `Waiting for all franchises to confirm (${summary.confirmed_count}/${summary.total_participating_franchises} confirmed; pending: ${pendingCodes}).`,
      };
    }

    if (summary.total_unique_players === 0) {
      return {
        success: false,
        error: 'All franchises selected 0 players. Proceed directly to Final Evaluation instead.',
      };
    }

    const uniqueIdSet = new Set(summary.unique_selected_player_ids);
    const eligibleUnsold = this.getEligibleRound2UnsoldPlayers(room);
    const seen = new Set<string>();
    const combinedPool: Player[] = [];

    // Combine deduplicated eligible Round 1 unsold players while preserving original base_price exactly
    for (const player of eligibleUnsold) {
      if (!uniqueIdSet.has(player.id) || seen.has(player.id)) continue;
      seen.add(player.id);
      combinedPool.push(player);
    }

    if (combinedPool.length === 0) {
      return {
        success: false,
        error: 'No eligible unsold players remain for Round 2.',
      };
    }

    const resolvedOrder = orderType || room.settings.order_type || 'auction_list';
    if (resolvedOrder !== 'auction_list') {
      this.sortPool(combinedPool, resolvedOrder, 'IPL');
    }

    room.pool = combinedPool;
    room.unsold_pool = room.unsold_pool.filter(p => !uniqueIdSet.has(p.id));
    room.stage = 'unsold_auction';
    room.auction_state.stage = 'unsold_auction';
    room.auction_state.phase = 'unsold_round';
    room.auction_state.round_number = 2;
    room.auction_state.round1_completed = true;
    room.auction_state.round2_selection_completed = true;
    room.auction_state.round2_completed = false;
    room.auction_state.total_pool_count = room.pool.length;
    room.auction_state.remaining_pool_count = room.pool.length;
    room.auction_state.current_player_index = -1;
    room.auction_state.current_player = null;

    this.addCommentary(
      room,
      `⚡ ROUND 2 ACCELERATED AUCTION STARTING! ${room.pool.length} unique unsold player${room.pool.length === 1 ? '' : 's'} nominated across ${summary.total_nominations} franchise selection${summary.total_nominations === 1 ? '' : 's'}.`,
      'stage'
    );
    this.io.to(room.room_code).emit('stage_transitioned', {
      stage: 'unsold_auction',
      auction_state: this.getPublicState(room),
    });
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'round2_accelerated_started').catch(() => { });

    this.scheduleNextPlayer(room, 2500);
    return { success: true, playerCount: room.pool.length };
  }

  public proceedFromZeroSelectionToEvaluation(
    roomCode: string,
    hostSessionId: string
  ): { success: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found.' };
    if (room.host_session_id !== hostSessionId) {
      return { success: false, error: 'Only the host can proceed to Final Evaluation.' };
    }
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, hostSessionId);
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (!this.isMiniAuctionRoom(room)) {
      return { success: false, error: 'Only available for IPL 2027 Mini Auction.' };
    }
    if (room.stage !== 'round2_selection' || room.auction_state.phase !== 'round2_selection') {
      return { success: false, error: 'Round 2 Player Selection is not currently active.' };
    }

    const summary = this.buildRound2SelectionSummary(room);
    if (!summary.all_confirmed) {
      return { success: false, error: 'All participating franchises must confirm before proceeding.' };
    }
    if (summary.total_unique_players > 0) {
      return { success: false, error: 'Players were nominated for Round 2. Start Round 2 Accelerated Auction instead.' };
    }

    room.auction_state.round2_selection_completed = true;
    room.auction_state.round2_completed = true;
    room.auction_state.remaining_pool_count = 0;
    room.auction_state.current_player = null;

    this.addCommentary(
      room,
      `📊 All franchises confirmed 0 nominations for Round 2. Advancing directly to Final Evaluation.`,
      'stage'
    );
    this.advanceFromRound2(room);
    return { success: true };
  }

  public isTradingEligible(room: RoomRecord): boolean {
    if (this.isMiniAuctionRoom(room)) {
      return false;
    }
    if (
      room.auction_state.round1_completed !== true ||
      room.auction_state.round2_completed !== true ||
      room.auction_state.trading_completed === true ||
      room.auction_state.phase === 'completed' ||
      room.stage === 'championship_recap'
    ) {
      return false;
    }

    const activeTeamsWithPlayers = Array.from(room.participants.values()).filter(
      p => !p.is_spectator && (p.squad?.length ?? 0) > 0
    );
    return activeTeamsWithPlayers.length >= 2;
  }

  private scheduleStageDeadlineTimer(room: RoomRecord, delayMs: number): void {
    if (room.stage_deadline_handle) {
      clearTimeout(room.stage_deadline_handle);
      room.stage_deadline_handle = null;
    }
    const safeDelay = Math.max(50, delayMs);
    room.stage_deadline_handle = setTimeout(() => {
      room.stage_deadline_handle = null;
      const latest = this.getRoom(room.room_code);
      if (!latest) return;
      if (latest.stage === 'trading_window' && latest.auction_state.phase === 'trading') {
        this.concludeTradingWindow(latest, 'Trading window deadline reached.');
      } else if (latest.stage === 'playing_xi_selection') {
        this.transitionStage(latest.room_code, latest.host_session_id, 'playing_xi_evaluation');
      }
    }, safeDelay);
  }

  public concludeTradingWindow(roomOrCode: RoomRecord | string, reason: string = 'Host concluded trading window.'): boolean {
    const room = typeof roomOrCode === 'string' ? this.getRoom(roomOrCode) : roomOrCode;
    if (!room) return false;
    if (room.auction_state.trading_completed) return false;

    if (room.stage_deadline_handle) {
      clearTimeout(room.stage_deadline_handle);
      room.stage_deadline_handle = null;
    }

    // Cancel any unaccepted pending trade offers cleanly without mutating executed swaps
    for (const offer of room.pending_trades.values()) {
      if (offer.status === 'pending' || offer.status === 'countered') {
        offer.status = 'cancelled';
        this.io.to(room.room_code).emit('trade_offer_updated', offer);
      }
    }

    room.auction_state.trading_completed = true;
    room.auction_state.stage_ends_at = undefined;
    room.auction_state.stage_duration_seconds = undefined;
    this.addCommentary(room, `🔒 ${reason} Finalizing trades and entering Final Evaluation.`, 'stage');

    return this.transitionStage(room.room_code, room.host_session_id, 'squad_evaluation');
  }

  private advanceFromRound2(room: RoomRecord): void {
    if (!room.auction_state.round1_completed || !room.auction_state.round2_completed) {
      return;
    }

    if (this.isMiniAuctionRoom(room)) {
      room.auction_state.trading_completed = true;
      this.addCommentary(
        room,
        `📊 Round 2 complete. Advancing directly to IPL 2027 Mini Auction Final Evaluation.`,
        'stage'
      );
      this.transitionStage(room.room_code, room.host_session_id, 'squad_evaluation');
      return;
    }

    if (this.isTradingEligible(room) && !room.auction_state.trading_started) {
      this.transitionStage(room.room_code, room.host_session_id, 'trading_window', 180);
      return;
    }

    room.auction_state.trading_completed = true;
    this.addCommentary(
      room,
      `📊 Round 1 & Round 2 complete. Advancing directly to Final Evaluation (Trade Round requires at least 2 squads with acquired players).`,
      'stage'
    );
    this.transitionStage(room.room_code, room.host_session_id, 'squad_evaluation');
  }

  public nextPlayer(room: RoomRecord) {
    if (room.next_player_handle) {
      clearTimeout(room.next_player_handle);
      room.next_player_handle = null;
    }

    if (
      this.isRoomTerminated(room) ||
      room.auction_state.phase === 'completed' ||
      room.stage === 'championship_recap' ||
      room.stage === 'round2_selection' ||
      room.stage === 'trading_window' ||
      room.stage === 'squad_evaluation' ||
      room.stage === 'playing_xi_selection' ||
      room.stage === 'playing_xi_evaluation'
    ) {
      return;
    }

    if (room.timer_handle) {
      clearInterval(room.timer_handle);
      room.timer_handle = null;
    }

    const activeParticipants = Array.from(room.participants.values()).filter(
      p => !p.is_spectator && (p.franchise !== null || Boolean(p.team_name))
    );
    const isMini = room.settings?.auction_format === 'IPL_2027_MINI';
    const allSquadsFull =
      activeParticipants.length > 0 &&
      activeParticipants.every(p => {
        if (isMini && room.mini_auction_state && p.franchise?.id) {
          const fState = room.mini_auction_state.franchises[p.franchise.id.toLowerCase()];
          if (fState && fState.availableSquadSlots !== null) {
            return fState.availableSquadSlots <= 0;
          }
        }
        return (p.squad?.length ?? 0) >= (room.settings?.squad_size ?? 15);
      });

    if (allSquadsFull || room.pool.length === 0) {
      // STAGE 1 -> STAGE 2 TRANSITION (strictly once)
      if (room.auction_state.round_number === 1 && !room.auction_state.round1_completed) {
        room.auction_state.round1_completed = true;

        if (isMini) {
          const eligibleUnsold = this.getEligibleRound2UnsoldPlayers(room);
          if (!allSquadsFull && room.settings.accelerated_round !== false && eligibleUnsold.length > 0) {
            this.openRound2Selection(room);
            return;
          }

          // No eligible unsold players remain or all squads full -> advance directly to Final Evaluation
          room.auction_state.round_number = 2;
          room.auction_state.round2_selection_completed = true;
          room.auction_state.round2_completed = true;
          room.auction_state.remaining_pool_count = 0;
          room.auction_state.current_player = null;
          this.addCommentary(
            room,
            `✅ Round 1 complete (no eligible unsold players or open squad slots for Round 2). Proceeding directly to Final Evaluation.`,
            'stage'
          );
          this.advanceFromRound2(room);
          return;
        }

        room.auction_state.round_number = 2;
        room.auction_state.stage = 'unsold_auction';
        room.stage = 'unsold_auction';

        if (!allSquadsFull && room.settings.accelerated_round !== false && room.unsold_pool.length > 0) {
          room.pool = [...room.unsold_pool];
          room.unsold_pool = [];
          room.auction_state.total_pool_count = room.pool.length;
          room.auction_state.remaining_pool_count = room.pool.length;
          room.auction_state.current_player_index = -1;
          room.auction_state.current_player = null;
          room.auction_state.phase = 'unsold_round';

          this.addCommentary(
            room,
            `⚡ ROUND 1 COMPLETE! ROUND 2 (Unsold Player Auction) is starting with ${room.pool.length} players.`,
            'stage'
          );
          this.io.to(room.room_code).emit('stage_transitioned', {
            stage: 'unsold_auction',
            auction_state: this.getPublicState(room),
          });
          this.broadcastState(room);
          this.saveRoomSnapshot(room.room_code, 'round1_completed').catch(() => { });

          this.scheduleNextPlayer(room, 2500);
          return;
        }

        // No eligible unsold players remain or all squads full -> Round 2 has 0 applicable players
        room.auction_state.round2_completed = true;
        room.auction_state.remaining_pool_count = 0;
        room.auction_state.current_player = null;
        this.addCommentary(
          room,
          `✅ Round 1 & Round 2 complete (no remaining eligible unsold players for Round 2).`,
          'stage'
        );
        this.advanceFromRound2(room);
        return;
      }

      // STAGE 2 COMPLETION (strictly once) -> Unlock STAGE 3: TRADE ROUND
      if (
        room.auction_state.round_number === 2 &&
        room.auction_state.round1_completed &&
        !room.auction_state.round2_completed
      ) {
        room.auction_state.round2_completed = true;
        room.auction_state.remaining_pool_count = 0;
        room.auction_state.current_player = null;
        this.addCommentary(room, `🏁 ROUND 2 COMPLETE! All auction rounds have finished.`, 'stage');
        this.advanceFromRound2(room);
        return;
      }

      return;
    }

    const nextPlayer = room.pool.shift()!;
    const category = getPlayerCategory(nextPlayer);
    room.auction_state.current_player_index++;
    room.auction_state.current_player = nextPlayer;
    room.auction_state.current_category = category;
    room.auction_state.current_bid = 0;
    room.auction_state.current_bidder_id = null;
    room.auction_state.bids = [];
    room.auction_state.withdrawn_participant_ids = [];
    room.auction_state.passed_participant_ids = [];
    room.auction_state.pass_count = 0;
    room.auction_state.total_eligible_passers = this.getEligibleBidders(room).length;
    room.auction_state.remaining_pool_count = room.pool.length;
    room.auction_state.is_paused = false;
    room.current_player_passes.clear();
    room.current_player_bid_count = 0;
    room.is_processing_unsold = false;
    room.elite_challenge = null;
    if (room.elite_challenge_timer_handle) {
      clearInterval(room.elite_challenge_timer_handle);
      room.elite_challenge_timer_handle = null;
    }
    if (room.elite_challenge_reveal_handle) {
      clearTimeout(room.elite_challenge_reveal_handle);
      room.elite_challenge_reveal_handle = null;
    }

    for (const p of room.participants.values()) {
      p.has_withdrawn_current = false;
    }

    // Sequence Step 1 & 2: Set Phase to ANNOUNCING
    room.auction_state.phase = 'announcing';
    room.auction_state.timer_ends_at = 0; // Timer does NOT run during announcement!
    room.client_announcement_completions = new Set();
    room.closing_warning_bid_key = null;

    if (room.announcement_timeout_handle) {
      clearTimeout(room.announcement_timeout_handle);
      room.announcement_timeout_handle = null;
    }

    const announcementText = buildPlayerIntroduction(nextPlayer);
    const wordCount = announcementText.split(/\s+/).length;
    // Optimized for natural 1.10x speech rate: eliminates unnecessary delays
    const announcementDurationMs = Math.max(3200, Math.min(5800, Math.round((wordCount / 2.7) * 1000) + 500));

    room.auction_state.announcement_text = announcementText;
    room.auction_state.announcement_duration_ms = announcementDurationMs;
    room.auction_state.announcement_started_at = Date.now();
    room.auction_state.announcement_ends_at = Date.now() + announcementDurationMs;

    this.addCommentary(room, announcementText, 'bid');

    this.io.to(room.room_code).emit('next_player', {
      player: nextPlayer,
      auction_state: this.getPublicState(room),
    });

    this.saveRoomSnapshot(room.room_code, 'next_player').catch(() => { });

    // Authoritative Server-Side Sequence: Bidding starts when announcement finishes
    room.announcement_timeout_handle = setTimeout(() => {
      this.startBiddingPhase(room);
    }, announcementDurationMs);
  }

  public startBiddingPhase(room: RoomRecord) {
    if (room.announcement_timeout_handle) {
      clearTimeout(room.announcement_timeout_handle);
      room.announcement_timeout_handle = null;
    }

    if (this.isRoomTerminated(room) || room.auction_state.phase !== 'announcing' || room.auction_state.is_paused) {
      return;
    }

    room.auction_state.phase = 'bidding';
    room.auction_state.total_eligible_passers = this.getEligibleBidders(room).length;
    room.auction_state.bidding_started_at = Date.now();
    const durationMs = room.settings.timer_seconds * 1000;
    room.auction_state.timer_ends_at = Date.now() + durationMs;

    this.io.to(room.room_code).emit('bidding_started', {
      player: room.auction_state.current_player!,
      timer_ends_at: room.auction_state.timer_ends_at,
      timer_seconds: room.settings.timer_seconds,
      auction_state: this.getPublicState(room),
    });

    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'bidding_started').catch(() => { });
    this.startTimerLoop(room);
  }

  public handleClientAnnouncementCompleted(roomCode: string, sessionId: string, playerId: string) {
    const room = this.getRoom(roomCode);
    if (!room || this.isRoomTerminated(room) || room.auction_state.phase !== 'announcing' || room.auction_state.is_paused) return;
    if (room.auction_state.current_player?.id !== playerId) return;

    room.client_announcement_completions.add(sessionId);

    // If all connected active managers finished playback, start bidding after a short 400ms buffer
    const activeManagers = Array.from(room.participants.values()).filter(
      p => !p.is_spectator && p.is_connected !== false
    );
    const allCompleted =
      activeManagers.length > 0 &&
      activeManagers.every(p => room.client_announcement_completions.has(p.id));

    if (allCompleted) {
      if (room.announcement_timeout_handle) {
        clearTimeout(room.announcement_timeout_handle);
        room.announcement_timeout_handle = setTimeout(() => {
          this.startBiddingPhase(room);
        }, 400);
      }
    }
  }

  private startTimerLoop(room: RoomRecord) {
    if (room.timer_handle) {
      clearInterval(room.timer_handle);
    }

    room.timer_handle = setInterval(() => {
      const now = Date.now();

      if (room.host_disconnect_time && now - room.host_disconnect_time > 60000 && !room.auction_state.is_paused) {
        this.pauseAuction(room.room_code, room.host_session_id, true);
        this.io.to(room.room_code).emit('error_message', {
          message: 'Host has been disconnected for over 60 seconds. Auction automatically paused.',
        });
      }

      if (room.auction_state.is_paused) {
        return;
      }

      const remainingMs = Math.max(0, room.auction_state.timer_ends_at - now);
      const remainingSec = Math.ceil(remainingMs / 1000);

      this.io.to(room.room_code).emit('timer_tick', {
        timer_remaining: remainingSec,
        server_time: now,
      });

      // Final 5-second closing warning broadcast
      if (
        room.auction_state.phase === 'bidding' &&
        !room.auction_state.is_paused &&
        remainingSec === 5
      ) {
        const bidderId = room.auction_state.current_bidder_id;
        const bidder = bidderId ? room.participants.get(bidderId) : null;
        const currentBidKey = `${room.auction_state.current_player?.id || ''}_${room.auction_state.current_bid}_${bidderId || 'nobid'}`;

        if (room.closing_warning_bid_key !== currentBidKey) {
          room.closing_warning_bid_key = currentBidKey;
          this.io.to(room.room_code).emit('auction_closing_warning', {
            timer_remaining: 5,
            highest_bidder_team: bidder?.team_name || bidder?.franchise?.name || null,
            highest_bidder_short_code: bidder?.team_short_code || bidder?.franchise?.short_code || null,
            current_bid: room.auction_state.current_bid,
            player_name: room.auction_state.current_player?.name || null,
          });
        }
      }

      if (remainingMs <= 0) {
        clearInterval(room.timer_handle!);
        room.timer_handle = null;
        this.handleTimerExpired(room);
      }
    }, 200);
  }

  public placeBid(roomCode: string, sessionId: string, incrementOrAmount: number, isExplicitAmount: boolean = false): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;

    if (this.isRoomTerminated(room)) {
      const participant = room.participants.get(sessionId);
      const recipient = participant?.socket_id || sessionId;
      this.io.to(recipient).emit('bid_rejected', {
        reason: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.`,
      });
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }

    if (room.is_processing_bid) return false;
    room.is_processing_bid = true;

    try {
      const participant = room.participants.get(sessionId);
      const recipient = participant?.socket_id || sessionId;

      if (!participant || participant.is_spectator || participant.role === 'spectator') {
        this.io.to(recipient).emit('bid_rejected', { reason: 'Spectators cannot place bids.' });
        return false;
      }

      if (!participant.team_name && !participant.franchise) {
        this.io.to(recipient).emit('bid_rejected', { reason: 'Must set a team name to place bids.' });
        return false;
      }

      const validation = validateBid(
        participant,
        room.auction_state,
        room.settings,
        incrementOrAmount,
        isExplicitAmount,
        room.mini_auction_state
      );
      if (!validation.valid || !validation.expectedAmount) {
        this.io.to(recipient).emit('bid_rejected', { reason: validation.reason || 'Invalid bid.' });
        return false;
      }

      const newBidAmount = validation.expectedAmount;
      const player = room.auction_state.current_player!;

      const teamName = participant.team_name || participant.franchise?.name || participant.display_name;
      const teamShortCode = participant.team_short_code || participant.franchise?.short_code || deriveTeamShortCode(teamName);
      const teamColor = participant.team_color || participant.franchise?.color || '#F9CD05';

      const bidRecord: Bid = {
        id: `bid-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        player_id: player.id,
        participant_id: participant.id,
        team_name: teamName,
        franchise_name: teamName,
        franchise_short_code: teamShortCode,
        franchise_color: teamColor,
        amount: newBidAmount,
        timestamp: Date.now(),
      };

      const previousBidderId = room.auction_state.current_bidder_id;
      room.auction_state.current_bid = newBidAmount;
      room.auction_state.current_bidder_id = participant.id;
      room.auction_state.bids.unshift(bidRecord);
      if (room.auction_state.bids.length > 10) {
        room.auction_state.bids.pop();
      }

      // Record bid event with monotonic sequence number per player in MySQL
      room.current_player_bid_count = (room.current_player_bid_count || 0) + 1;
      const bidSeq = room.current_player_bid_count;
      recordBidEvent(
        room.room_code,
        player.id,
        bidSeq,
        participant.id,
        newBidAmount
      ).catch(() => { });

      const durationMs = room.settings.timer_seconds * 1000;
      room.auction_state.timer_ends_at = Date.now() + durationMs;
      room.closing_warning_bid_key = null;

      // Commentary generation
      const participantCode = participant.team_short_code || participant.franchise?.short_code || 'Bidder';
      if (room.auction_state.bids.length >= 4 && previousBidderId && previousBidderId !== participant.id) {
        const prevParticipant = room.participants.get(previousBidderId);
        const prevCode = prevParticipant?.team_short_code || prevParticipant?.franchise?.short_code || 'opponent';
        this.addCommentary(
          room,
          `🔥 BIDDING BATTLE! ${participantCode} fires back with ${formatCurrency(newBidAmount)} against ${prevCode}!`,
          'bidding_war'
        );
      } else {
        this.addCommentary(
          room,
          `${participantCode} raised the bid to ${formatCurrency(newBidAmount)}`,
          'bid'
        );
      }

      this.io.to(room.room_code).emit('bid_success', {
        bid: bidRecord,
        auction_state: this.getPublicState(room),
      });

      // Trigger Elite Bid Challenge strictly ABOVE ₹18 Cr in IPL Mega Auction ONLY (once per player)
      if (
        shouldTriggerEliteBidChallenge({
          settings: room.settings,
          liveBidAmount: newBidAmount,
          playerId: player.id,
          triggeredPlayerIds: room.elite_challenge_triggered_ids,
          hasActiveChallenge:
            Boolean(room.elite_challenge) &&
            (room.elite_challenge!.status === 'OPEN' || room.elite_challenge!.status === 'TIE_BREAKER'),
        })
      ) {
        this.openEliteBidChallenge(room, player, newBidAmount, participant.id);
      }

      return true;
    } finally {
      room.is_processing_bid = false;
    }
  }

  public withdrawBid(roomCode: string, sessionId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;

    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }

    // Follow pause policy without unintended transition
    if (room.auction_state.is_paused) {
      return false;
    }

    if (room.auction_state.phase !== 'bidding') return false;

    const participant = room.participants.get(sessionId);
    if (!participant) return false;

    const recipient = participant.socket_id || sessionId;

    // Reject spectator passes
    if (participant.is_spectator || participant.role === 'spectator') {
      this.io.to(recipient).emit('error_message', { message: 'Spectators cannot pass or bid.' });
      return false;
    }

    // Cannot pass while holding the highest bid
    if (room.auction_state.current_bidder_id === sessionId) {
      this.io.to(recipient).emit('error_message', { message: 'Cannot pass while holding the highest bid.' });
      return false;
    }

    // Duplicate pass protection
    if (room.current_player_passes.has(sessionId)) {
      return true;
    }

    participant.has_withdrawn_current = true;
    room.current_player_passes.add(sessionId);

    if (!room.auction_state.withdrawn_participant_ids.includes(sessionId)) {
      room.auction_state.withdrawn_participant_ids.push(sessionId);
    }
    room.auction_state.passed_participant_ids = Array.from(room.current_player_passes);
    room.auction_state.pass_count = room.current_player_passes.size;

    const eligibleBidders = this.getEligibleBidders(room);
    room.auction_state.total_eligible_passers = eligibleBidders.length;

    // Broadcast updated pass telemetry immediately
    this.io.to(room.room_code).emit('pass_updated', {
      pass_count: room.auction_state.pass_count,
      total_eligible: room.auction_state.total_eligible_passers,
      passed_participant_ids: room.auction_state.passed_participant_ids,
    });

    this.io.to(room.room_code).emit('withdraw_success', { participant_id: sessionId });

    // 1. INSTANT UNSOLD — UNANIMOUS PASS CONDITION (no active bids)
    if (
      room.auction_state.current_bid === 0 &&
      room.auction_state.phase === 'bidding' &&
      !room.auction_state.is_paused &&
      room.current_player_passes.size >= eligibleBidders.length &&
      eligibleBidders.length > 0
    ) {
      // Atomic guard to prevent race conditions from simultaneous final passes
      if (room.is_processing_unsold) return true;
      room.is_processing_unsold = true;

      // Invalidate and clear countdown timer immediately!
      if (room.timer_handle) {
        clearInterval(room.timer_handle);
        room.timer_handle = null;
      }

      const player = room.auction_state.current_player;
      this.addCommentary(
        room,
        `⚡ UNANIMOUS PASS (${room.current_player_passes.size}/${eligibleBidders.length})! ${player?.name || 'Player'} is immediately UNSOLD.`,
        'unsold'
      );

      // Process unsold transition via standard handleTimerExpired to ensure persistent DB state
      this.handleTimerExpired(room);
      return true;
    }

    // 2. ALL OTHER PARTICIPANTS WITHDRAWN (when valid bid exists)
    if (room.auction_state.current_bidder_id && room.auction_state.current_bid > 0) {
      const remainingNonWithdrawn = eligibleBidders.filter(
        p => !p.has_withdrawn_current && p.id !== room.auction_state.current_bidder_id
      );

      if (remainingNonWithdrawn.length === 0 && eligibleBidders.length >= 2) {
        if (room.timer_handle) {
          clearInterval(room.timer_handle);
          room.timer_handle = null;
        }
        this.handleTimerExpired(room);
        return true;
      }
    }

    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public passPlayer(roomCode: string, sessionId: string): boolean {
    return this.withdrawBid(roomCode, sessionId);
  }

  private resolveExpiredBiddingPlayer(
    room: RoomRecord,
    options: { isRecovery?: boolean; now?: number } = {}
  ): 'sold' | 'unsold' | 'error' | 'noop' {
    const isRecovery = options.isRecovery === true;
    const now = options.now ?? Date.now();
    if (!isRecovery && this.isRoomTerminated(room)) return 'noop';

    const player = room.auction_state.current_player;
    if (!player) return 'noop';

    const winner = room.auction_state.current_bidder_id
      ? room.participants.get(room.auction_state.current_bidder_id)
      : undefined;

    if (winner && room.auction_state.current_bid > 0) {
      const finalPrice = room.auction_state.current_bid;
      const alreadySold =
        room.all_completed_bids.some(b => b.player_id === player.id) ||
        (room.settings.auction_format === 'IPL_2027_MINI' &&
          Boolean(room.mini_auction_state?.soldPlayerIds.includes(player.id))) ||
        Array.from(room.participants.values()).some(p =>
          p.squad.some(s => s.player_id === player.id)
        );

      if (alreadySold) {
        if (!isRecovery) {
          return 'noop';
        }
        room.auction_state.phase = 'sold';
        return 'sold';
      }

      if (room.settings.auction_format === 'IPL_2027_MINI') {
        if (!room.mini_auction_state) {
          if (!isRecovery) {
            this.io.to(room.room_code).emit('error_message', {
              message: 'Mini Auction configuration is incomplete. Sale cannot be processed.',
            });
          } else {
            this.addCommentary(
              room,
              `Mini Auction configuration is incomplete during recovery; sale for ${player.name} could not be finalized automatically.`,
              'stage'
            );
          }
          return 'error';
        }
        const saleResult = processMiniAuctionSale(room.mini_auction_state, winner, player, finalPrice, now);
        if (!saleResult.success) {
          if (!isRecovery) {
            this.io.to(room.room_code).emit('error_message', {
              message: saleResult.reason || 'Mini Auction sale validation failed.',
            });
          } else {
            this.addCommentary(
              room,
              `Recovery sale validation blocked for ${player.name}: ${saleResult.reason || 'Validation failed.'}`,
              'stage'
            );
          }
          return 'error';
        }
      } else {
        winner.purse_remaining -= finalPrice;
        winner.squad.push({
          player_id: player.id,
          player,
          bought_for: finalPrice,
          timestamp: now,
        });
      }

      room.auction_state.phase = 'sold';
      room.auction_state.sold_count++;

      room.all_completed_bids.push({
        player_id: player.id,
        player,
        bids_count: room.current_player_bid_count || room.auction_state.bids.length,
        final_price: finalPrice,
        winner_id: winner.id,
        round_number: room.auction_state.round_number || 1,
        sequence_number: room.all_completed_bids.length + 1,
        timestamp: now,
      });

      this.refreshParticipantMetrics(room);

      if (!isRecovery) {
        const isRecord = room.all_completed_bids.every(b => finalPrice >= b.final_price);
        if (isRecord && finalPrice >= 15_00_00_000) {
          this.addCommentary(
            room,
            `💰 RECORD SIGNING! ${player.name} signs with ${winner.team_short_code || winner.franchise?.short_code || 'Team'} for ${formatCurrency(finalPrice)}!`,
            'record'
          );
        } else {
          this.addCommentary(
            room,
            `🔨 SOLD! ${player.name} acquired by ${winner.team_name || winner.franchise?.name || 'Team'} for ${formatCurrency(finalPrice)}`,
            'sold'
          );
        }

        this.io.to(room.room_code).emit('player_sold', {
          player,
          winner,
          price: finalPrice,
          auction_state: this.getPublicState(room),
        });

        this.saveRoomSnapshot(room.room_code, 'player_sold').catch(() => { });

        // Allow 5000ms for gavel hammer strike and sold voice announcement to complete before next player
        this.scheduleNextPlayer(room, 5000);
      }

      return 'sold';
    } else {
      if (!isRecovery && room.auction_state.phase === 'unsold') {
        return 'noop';
      }

      if (room.settings.auction_format === 'IPL_2027_MINI' && room.mini_auction_state) {
        processMiniAuctionUnsold(room.mini_auction_state, player);
      }

      room.auction_state.phase = 'unsold';
      const alreadyInUnsoldPool = room.unsold_pool.some(p => p.id === player.id);
      if (!alreadyInUnsoldPool) {
        room.unsold_pool.push(player);
        room.auction_state.unsold_count++;
      } else if (!isRecovery) {
        room.auction_state.unsold_count++;
      }

      if (!isRecovery) {
        this.addCommentary(
          room,
          `⚠️ UNSOLD: ${player.name} (${formatCurrency(player.base_price)}) remains unsold and joins the Unsold pool.`,
          'unsold'
        );

        this.io.to(room.room_code).emit('player_unsold', {
          player,
          auction_state: this.getPublicState(room),
        });

        this.saveRoomSnapshot(room.room_code, 'player_unsold').catch(() => { });

        // Allow 4500ms for gavel hammer strike and unsold voice announcement to complete before next player
        this.scheduleNextPlayer(room, 4500);
      }

      return 'unsold';
    }
  }

  private handleTimerExpired(room: RoomRecord) {
    this.resolveExpiredBiddingPlayer(room, { isRecovery: false });
  }

  public pauseAuction(roomCode: string, sessionId: string, force: boolean = false): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      if (!force) this.emitTerminatedRejection(room, sessionId);
      return false;
    }
    if (!force && room.host_session_id !== sessionId) return false;
    if (
      (room.auction_state.phase !== 'bidding' && room.auction_state.phase !== 'announcing') ||
      room.auction_state.is_paused
    ) {
      return false;
    }

    if (room.auction_state.phase === 'announcing') {
      if (room.announcement_timeout_handle) {
        clearTimeout(room.announcement_timeout_handle);
        room.announcement_timeout_handle = null;
      }
      const remainingMs = Math.max(1000, (room.auction_state.announcement_ends_at || Date.now()) - Date.now());
      room.auction_state.pause_remaining_ms = remainingMs;
    } else {
      if (room.timer_handle) {
        clearInterval(room.timer_handle);
        room.timer_handle = null;
      }
      const remainingMs = Math.max(0, room.auction_state.timer_ends_at - Date.now());
      room.auction_state.pause_remaining_ms = remainingMs > 0 ? remainingMs : room.settings.timer_seconds * 1000;
    }

    room.auto_paused_reason = force ? 'host_disconnect' : null;
    room.auction_state.is_paused = true;

    this.io.to(room.room_code).emit('auction_paused');
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public resumeAuction(roomCode: string, sessionId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== sessionId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }
    if (!room.auction_state.is_paused) return false;

    room.auto_paused_reason = null;

    if (room.auction_state.phase === 'announcing') {
      const savedMs = room.auction_state.pause_remaining_ms;
      const remainingMs = savedMs && savedMs > 500 ? savedMs : 3000;
      room.auction_state.announcement_ends_at = Date.now() + remainingMs;
      room.auction_state.pause_remaining_ms = undefined;
      room.auction_state.is_paused = false;
      if (room.announcement_timeout_handle) {
        clearTimeout(room.announcement_timeout_handle);
      }
      room.announcement_timeout_handle = setTimeout(() => {
        this.startBiddingPhase(room);
      }, remainingMs);
    } else if (room.auction_state.phase === 'unsold' || room.auction_state.phase === 'sold') {
      // Transition out of resolved player state reliably to the next player
      room.auction_state.pause_remaining_ms = undefined;
      room.auction_state.is_paused = false;
      this.scheduleNextPlayer(room, 500);
    } else if (room.auction_state.phase === 'bidding') {
      const savedMs = room.auction_state.pause_remaining_ms;
      const fallbackMs = room.settings.timer_seconds * 1000;
      const remainingMs = savedMs && savedMs > 1000 ? Math.min(fallbackMs, savedMs) : fallbackMs;
      room.auction_state.timer_ends_at = Date.now() + remainingMs;
      room.auction_state.pause_remaining_ms = undefined;
      room.auction_state.is_paused = false;
      this.startTimerLoop(room);
    } else {
      room.auction_state.pause_remaining_ms = undefined;
      room.auction_state.is_paused = false;
    }

    this.io.to(room.room_code).emit('auction_resumed', room.auction_state.timer_ends_at);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public skipPlayer(roomCode: string, sessionId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== sessionId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }
    if (room.auction_state.phase !== 'bidding' && room.auction_state.phase !== 'announcing') return false;

    if (room.announcement_timeout_handle) {
      clearTimeout(room.announcement_timeout_handle);
      room.announcement_timeout_handle = null;
    }

    if (room.timer_handle) {
      clearInterval(room.timer_handle);
      room.timer_handle = null;
    }

    const player = room.auction_state.current_player;
    if (player) {
      if (room.settings.auction_format === 'IPL_2027_MINI' && room.mini_auction_state) {
        processMiniAuctionUnsold(room.mini_auction_state, player);
      }
      if (!room.unsold_pool.some(p => p.id === player.id)) {
        room.unsold_pool.push(player);
      }
    }

    room.auction_state.phase = 'unsold';
    this.addCommentary(room, `⏭️ ${player?.name || 'Player'} skipped by host.`, 'unsold');
    this.io.to(room.room_code).emit('player_unsold', {
      player: player!,
      auction_state: this.getPublicState(room),
    });

    room.auction_state.unsold_count++;
    this.scheduleNextPlayer(room, 2000);
    return true;
  }

  public requestNextPlayer(roomCode: string, sessionId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }

    // Reliable transition guard: allow advancing if stuck in unsold or sold phase
    if (room.auction_state.phase !== 'unsold' && room.auction_state.phase !== 'sold') {
      return false;
    }

    if (room.next_player_handle) {
      clearTimeout(room.next_player_handle);
      room.next_player_handle = null;
    }

    room.auction_state.is_paused = false;
    this.nextPlayer(room);
    return true;
  }

  public leaveRoom(roomCode: string, sessionId: string, socketId?: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;

    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId, socketId);
      return false;
    }

    const participant = room.participants.get(sessionId);
    if (!participant) return false;

    const now = Date.now();
    participant.is_connected = false;
    participant.last_active = now;
    participant.has_exited = true;
    participant.exited_at = now;
    if (participant.participation_status !== 'DISQUALIFIED') {
      participant.participation_status = 'EXITED';
    }

    const releasedMiniLobbyFranchise =
      room.settings.auction_format === 'IPL_2027_MINI' &&
      room.auction_state.phase === 'lobby';
    if (releasedMiniLobbyFranchise) {
      participant.franchise = null;
      participant.team_name = '';
      participant.team_name_normalized = '';
      participant.team_short_code = '';
    }

    // If host leaves, record disconnect time so existing host-absence safety applies,
    // while active managers remain.
    if (participant.id === room.host_session_id) {
      room.host_disconnect_time = now;
    }

    if (room.auction_state.phase === 'bidding' || room.auction_state.phase === 'announcing') {
      room.auction_state.total_eligible_passers = this.getEligibleBidders(room).length;
    }

    const evaluation = this.evaluateActiveParticipantsAndTerminate(room.room_code);

    // Persist explicit exit in MySQL without overwriting DISQUALIFIED if termination triggered
    db.roomParticipant.updateMany({
      where: {
        room_code: room.room_code,
        session_id: sessionId,
      },
      data: evaluation.terminated
        ? { exited_at: new Date(now) }
        : {
            participation_status: 'EXITED',
            exited_at: new Date(now),
            ...(releasedMiniLobbyFranchise
              ? {
                  franchise_id: null,
                  franchise_name: null,
                  franchise_code: null,
                  franchise_color: null,
                  team_name: null,
                  team_name_normalized: null,
                  team_short_code: null,
                }
              : {}),
          },
    }).catch(() => { });

    if (!evaluation.terminated) {
      if (room.stage === 'round2_selection' && room.auction_state.phase === 'round2_selection') {
        this.io.to(room.room_code).emit('round2_selection_updated', this.buildRound2SelectionSummary(room));
      }
      this.broadcastState(room);
      this.saveRoomSnapshot(room.room_code, 'participant_exited').catch(() => { });
    }
    return true;
  }

  /**
   * Server-authoritative evaluator executed after explicit manager exits.
   * Counts active, non-spectator franchise managers only (temporarily disconnected
   * managers who have not explicitly exited remain counted as active).
   * Terminates atomically and idempotently when active manager count reaches zero.
   */
  public evaluateActiveParticipantsAndTerminate(roomCode: string): {
    evaluated: boolean;
    activeCount: number;
    totalManagers: number;
    terminated: boolean;
    alreadyTerminated: boolean;
  } {
    const room = this.getRoom(roomCode);
    if (!room) {
      return {
        evaluated: false,
        activeCount: 0,
        totalManagers: 0,
        terminated: false,
        alreadyTerminated: false,
      };
    }

    if (this.isRoomTerminated(room) || room.is_terminating) {
      return {
        evaluated: true,
        activeCount: 0,
        totalManagers: 0,
        terminated: true,
        alreadyTerminated: true,
      };
    }

    const nonSpectators = Array.from(room.participants.values()).filter(
      p => !p.is_spectator && p.role !== 'spectator'
    );
    const withTeam = nonSpectators.filter(p => Boolean(p.franchise) || Boolean(p.team_name));
    const franchiseManagers = withTeam.length > 0 ? withTeam : nonSpectators;
    const activeManagers = franchiseManagers.filter(
      p => !p.has_exited && p.participation_status !== 'EXITED' && p.participation_status !== 'DISQUALIFIED'
    );

    // Do not auto-terminate unstarted lobbies or normally completed auctions
    if (
      room.auction_state.phase === 'lobby' ||
      room.auction_state.phase === 'completed' ||
      room.stage === 'championship_recap'
    ) {
      return {
        evaluated: false,
        activeCount: activeManagers.length,
        totalManagers: franchiseManagers.length,
        terminated: false,
        alreadyTerminated: false,
      };
    }

    if (franchiseManagers.length > 0 && activeManagers.length === 0) {
      const didTerminate = this.terminateAuction(room, ALL_MANAGERS_EXITED_REASON);
      return {
        evaluated: true,
        activeCount: 0,
        totalManagers: franchiseManagers.length,
        terminated: true,
        alreadyTerminated: !didTerminate,
      };
    }

    return {
      evaluated: true,
      activeCount: activeManagers.length,
      totalManagers: franchiseManagers.length,
      terminated: false,
      alreadyTerminated: false,
    };
  }

  public terminateAuction(
    roomOrCode: RoomRecord | string,
    reason: string = ALL_MANAGERS_EXITED_REASON
  ): boolean {
    const room = typeof roomOrCode === 'string' ? this.getRoom(roomOrCode) : roomOrCode;
    if (!room) return false;

    // Atomic idempotency guard: never emit duplicate termination events or mutate twice
    if (this.isRoomTerminated(room) || room.is_terminating) {
      return false;
    }

    room.is_terminating = true;
    try {
      this.clearRoomTimers(room);
      room.is_processing_bid = false;
      room.is_processing_unsold = false;
    room.elite_challenge = null;
    if (room.elite_challenge_timer_handle) {
      clearInterval(room.elite_challenge_timer_handle);
      room.elite_challenge_timer_handle = null;
    }
    if (room.elite_challenge_reveal_handle) {
      clearTimeout(room.elite_challenge_reveal_handle);
      room.elite_challenge_reveal_handle = null;
    }

      const now = Date.now();
      room.status = 'terminated';
      room.termination_reason = reason;
      room.terminated_at = now;
      room.terminated_by_system = true;

      room.auction_state.phase = 'terminated';
      room.auction_state.status = 'terminated';
      room.auction_state.is_paused = false;
      room.auction_state.pause_remaining_ms = undefined;
      room.auction_state.timer_ends_at = 0;
      room.auction_state.stage_ends_at = undefined;
      room.auction_state.stage_duration_seconds = undefined;
      room.auction_state.termination_reason = reason;
      room.auction_state.terminated_at = now;
      room.auction_state.terminated_by_system = true;
      room.auction_state.termination_message = ALL_MANAGERS_EXITED_MESSAGE;
      room.auction_state.total_eligible_passers = 0;

      // Cancel pending trades cleanly without deleting completed trades or squads
      for (const offer of room.pending_trades.values()) {
        if (offer.status === 'pending' || offer.status === 'countered') {
          offer.status = 'cancelled';
          this.io.to(room.room_code).emit('trade_offer_updated', offer);
        }
      }

      // Disqualify all participating managers while preserving squads, purse, and bid records
      for (const p of room.participants.values()) {
        if (!p.is_spectator && p.role !== 'spectator') {
          p.participation_status = 'DISQUALIFIED';
          p.disqualification_reason = reason;
          p.disqualified_at = now;
        }
      }

      this.addCommentary(
        room,
        `⛔ AUCTION TERMINATED: ${ALL_MANAGERS_EXITED_MESSAGE}`,
        'stage'
      );

      const payload: AuctionTerminatedPayload = {
        roomCode: room.room_code,
        reason,
        terminatedAt: now,
        message: ALL_MANAGERS_EXITED_MESSAGE,
        sportType: room.settings.sport_type,
        participants: Array.from(room.participants.values()),
      };

      // Emit dedicated event exactly once to all connected clients in the room
      this.io.to(room.room_code).emit('auction_terminated', payload);
      this.broadcastState(room);

      // Persist disqualifications BEFORE marking room terminated so observers never read stale EXITED rows
      (async () => {
        await db.roomParticipant.updateMany({
          where: {
            room_code: room.room_code,
            is_spectator: false,
          },
          data: {
            participation_status: 'DISQUALIFIED',
            disqualification_reason: reason,
            disqualified_at: new Date(now),
          },
        });
        await db.room.updateMany({
          where: { room_code: room.room_code },
          data: {
            status: 'terminated',
            termination_reason: reason,
            terminated_at: new Date(now),
            terminated_by_system: true,
          },
        });
      })()
        .catch(err => {
          console.error(`[TERMINATE DB ERROR] Room ${room.room_code}:`, err?.message || err);
        })
        .finally(() => {
          this.saveRoomSnapshot(room.room_code, 'auction_terminated').catch(err => {
            console.error(`[TERMINATE SNAPSHOT ERROR] Room ${room.room_code}:`, err?.message || err);
          });
        });

      return true;
    } finally {
      room.is_terminating = false;
    }
  }

  public endAuctionEarly(roomCode: string, sessionId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== sessionId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, sessionId);
      return false;
    }

    if (room.timer_handle) {
      clearInterval(room.timer_handle);
      room.timer_handle = null;
    }
    if (room.next_player_handle) {
      clearTimeout(room.next_player_handle);
      room.next_player_handle = null;
    }

    this.completeAuction(room);
    return true;
  }

  // =========================================================================
  // WORKFLOW STAGE TRANSITIONS
  // =========================================================================

  public transitionStage(
    roomCode: string,
    hostSessionId: string,
    newStage: WorkflowStage,
    durationSeconds?: number
  ): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, hostSessionId);
      return false;
    }
    if (room.host_session_id !== hostSessionId) return false;

    // Never allow stage transitions once auction has permanently completed
    if (room.auction_state.phase === 'completed' || room.stage === 'championship_recap') {
      return false;
    }

    // Idempotency: ignore duplicate transitions to the exact same active stage (prevents resetting countdowns)
    if (room.stage === newStage) {
      return false;
    }

    const r1Done = Boolean(room.auction_state.round1_completed);
    const r2SelectionDone = Boolean(room.auction_state.round2_selection_completed);
    const r2Done = Boolean(room.auction_state.round2_completed);
    const isMini = this.isMiniAuctionRoom(room);

    // Enforce strict stage sequence:
    // Non-Mini: ROUND 1 (main_auction) -> ROUND 2 (unsold_auction) -> TRADE ROUND (trading_window) -> FINAL EVALUATION
    // IPL 2027 Mini: ROUND 1 (main_auction) -> ROUND 2 SELECTION (round2_selection) -> ROUND 2 ACCELERATED (unsold_auction) -> FINAL EVALUATION
    if (newStage === 'lobby') {
      return false;
    } else if (newStage === 'main_auction') {
      if (r1Done || room.stage !== 'lobby') return false;
    } else if (newStage === 'round2_selection') {
      if (!isMini || !r1Done || r2SelectionDone || r2Done) return false;
    } else if (newStage === 'unsold_auction') {
      if (!r1Done || r2Done) return false;
      if (isMini && !r2SelectionDone) return false;
    } else if (newStage === 'trading_window') {
      if (
        isMini ||
        !r1Done ||
        !r2Done ||
        room.auction_state.trading_started === true ||
        room.auction_state.trading_completed === true ||
        !this.isTradingEligible(room) ||
        (room.stage !== 'unsold_auction' && room.stage !== 'main_auction')
      ) {
        return false;
      }
    } else if (newStage === 'squad_evaluation') {
      if (!r1Done || !r2Done) return false;
      if (room.stage === 'playing_xi_selection' || room.stage === 'playing_xi_evaluation') return false;
    } else if (newStage === 'playing_xi_selection') {
      if (!r1Done || !r2Done) return false;
      if (isMini && room.stage !== 'squad_evaluation') return false;
      if (!isMini && room.stage !== 'trading_window' && room.stage !== 'squad_evaluation') return false;
    } else if (newStage === 'playing_xi_evaluation') {
      if (!r1Done || !r2Done) return false;
      if (room.stage !== 'squad_evaluation' && room.stage !== 'playing_xi_selection') return false;
    }

    this.clearRoomTimers(room);

    // Finalize trading flags/offers cleanly when exiting trading_window
    if (room.stage === 'trading_window' && newStage !== 'trading_window') {
      room.auction_state.trading_completed = true;
      room.auction_state.stage_ends_at = undefined;
      room.auction_state.stage_duration_seconds = undefined;
      for (const offer of room.pending_trades.values()) {
        if (offer.status === 'pending' || offer.status === 'countered') {
          offer.status = 'cancelled';
          this.io.to(room.room_code).emit('trade_offer_updated', offer);
        }
      }
    }

    room.stage = newStage;
    room.auction_state.stage = newStage;

    if (newStage === 'main_auction') {
      room.auction_state.phase = 'bidding';
      // Generate sequence only once; never re-randomize an ongoing auction sequence
      if (room.auction_state.current_player_index < 0) {
        this.sortPool(room.pool, room.settings.order_type, room.settings.sport_type);
      }
      this.scheduleNextPlayer(room, 1000);
    } else if (newStage === 'round2_selection') {
      this.openRound2Selection(room);
      return true;
    } else if (newStage === 'unsold_auction') {
      room.auction_state.round_number = 2;
      room.auction_state.phase = 'unsold_round';
      if (room.pool.length === 0 && room.unsold_pool.length > 0) {
        room.pool = [...room.unsold_pool];
        room.unsold_pool = [];
      }
      this.addCommentary(room, `⚡ Stage changed to Unsold Auction round (${room.pool.length} players).`, 'stage');
      this.scheduleNextPlayer(room, 1500);
    } else if (newStage === 'trading_window') {
      room.auction_state.phase = 'trading';
      room.auction_state.trading_started = true;
      room.auction_state.trading_completed = false;
      room.auction_state.current_player = null;
      const dur = durationSeconds || 180;
      room.auction_state.stage_duration_seconds = dur;
      room.auction_state.stage_ends_at = Date.now() + dur * 1000;
      this.scheduleStageDeadlineTimer(room, dur * 1000);
      this.addCommentary(
        room,
        `🤝 TRADE ROUND OPEN! Player-for-player swaps active for ${Math.round(dur / 60)} minutes.`,
        'stage'
      );
    } else if (newStage === 'squad_evaluation') {
      room.auction_state.phase = 'evaluation';
      room.auction_state.trading_completed = true;
      room.auction_state.stage_ends_at = undefined;
      room.auction_state.stage_duration_seconds = undefined;
      this.refreshParticipantMetrics(room);
      room.results = computeAuctionResults(
        room.room_code,
        Array.from(room.participants.values()),
        room.settings,
        room.all_completed_bids,
        room.completed_trades,
        Array.from(room.playing_xi_submissions.values())
      );
      if (room.settings.auction_format === 'IPL_2027_MINI') {
        room.results.auction_format = 'IPL_2027_MINI';
        room.results.mini_evaluation = computeMiniAuctionEvaluation({
          roomCode: room.room_code,
          roomName: room.name,
          status: room.status || 'evaluation',
          participants: Array.from(room.participants.values()),
          miniState: room.mini_auction_state,
          settings: room.settings,
          allCompletedBids: room.all_completed_bids,
          unsoldPool: room.unsold_pool,
          startedAt: room.auction_state.auction_started_at ?? null,
          completedAt: room.results.completed_at,
        });
      }
      this.addCommentary(room, `📊 FINAL EVALUATION: Squad composition, purse balances, and 5-pillar rankings complete.`, 'stage');
    } else if (newStage === 'playing_xi_selection') {
      room.auction_state.phase = 'playing_xi';
      room.auction_state.trading_completed = true;
      const dur = durationSeconds || 120;
      room.auction_state.stage_duration_seconds = dur;
      room.auction_state.stage_ends_at = Date.now() + dur * 1000;
      const label = room.settings.sport_type === 'PKL' ? 'STARTING 7' : 'PLAYING XI';
      this.addCommentary(room, `🏏 ${label} SELECTION ACTIVE! Managers, assemble your matchday squad.`, 'stage');
    } else if (newStage === 'playing_xi_evaluation') {
      room.auction_state.phase = 'evaluation';
      room.auction_state.trading_completed = true;
      room.auction_state.stage_ends_at = undefined;
      room.auction_state.stage_duration_seconds = undefined;
      this.refreshParticipantMetrics(room);
      room.results = computeAuctionResults(
        room.room_code,
        Array.from(room.participants.values()),
        room.settings,
        room.all_completed_bids,
        room.completed_trades,
        Array.from(room.playing_xi_submissions.values())
      );
      if (room.settings.auction_format === 'IPL_2027_MINI') {
        room.results.auction_format = 'IPL_2027_MINI';
        room.results.mini_evaluation = computeMiniAuctionEvaluation({
          roomCode: room.room_code,
          roomName: room.name,
          status: room.status || 'evaluation',
          participants: Array.from(room.participants.values()),
          miniState: room.mini_auction_state,
          settings: room.settings,
          allCompletedBids: room.all_completed_bids,
          unsoldPool: room.unsold_pool,
          startedAt: room.auction_state.auction_started_at ?? null,
          completedAt: room.results.completed_at,
        });
      }
      this.addCommentary(room, `📋 LINEUP RANKINGS: Matchday lineup evaluation complete.`, 'stage');
    } else if (newStage === 'championship_recap') {
      this.completeAuction(room);
      return true;
    }

    this.io.to(room.room_code).emit('stage_transitioned', {
      stage: newStage,
      auction_state: this.getPublicState(room),
    });

    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  // =========================================================================
  // UNSOLD AUCTION CONFIGURATION
  // =========================================================================

  public configureUnsoldPool(
    roomCode: string,
    hostSessionId: string,
    playerIds: string[],
    orderType: OrderType = 'random'
  ): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== hostSessionId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, hostSessionId);
      return false;
    }
    if (this.isMiniAuctionRoom(room)) {
      return false;
    }
    // Block Round 2 configuration while Round 1 pool is active or after Round 2 / Trading already completed
    if (
      room.auction_state.round2_completed ||
      room.auction_state.trading_started ||
      room.stage === 'trading_window' ||
      room.auction_state.phase === 'completed' ||
      (room.auction_state.round_number === 1 && room.pool.length > 0)
    ) {
      return false;
    }

    const idSet = new Set(playerIds);
    const chosen = room.unsold_pool.filter(p => idSet.has(p.id));
    if (chosen.length === 0) return false;

    this.sortPool(chosen, orderType, room.settings.sport_type);
    room.pool = chosen;
    room.unsold_pool = room.unsold_pool.filter(p => !idSet.has(p.id));
    room.auction_state.round1_completed = true;
    room.auction_state.round2_completed = false;
    room.auction_state.total_pool_count = room.pool.length;
    room.auction_state.remaining_pool_count = room.pool.length;
    room.auction_state.round_number = 2;
    room.auction_state.phase = 'unsold_round';
    room.auction_state.stage = 'unsold_auction';
    room.stage = 'unsold_auction';

    this.addCommentary(room, `Host re-entered ${chosen.length} selected unsold players for Round 2 bidding.`, 'stage');
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'unsold_pool_configured').catch(() => { });

    this.scheduleNextPlayer(room, 1500);

    return true;
  }

  // =========================================================================
  // PLAYER-FOR-PLAYER TRADING WINDOW
  // =========================================================================

  public proposeTrade(
    roomCode: string,
    senderId: string,
    targetId: string,
    offeredPlayerId: string,
    requestedPlayerId: string
  ): { success: boolean; error?: string; offer?: TradeOffer } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found' };
    if (this.isRoomTerminated(room)) {
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (this.isMiniAuctionRoom(room)) {
      return { success: false, error: 'Trade Window is disabled for IPL 2027 Mini Auction.' };
    }

    if (
      room.stage !== 'trading_window' ||
      room.auction_state.phase !== 'trading' ||
      room.auction_state.round1_completed !== true ||
      room.auction_state.round2_completed !== true ||
      room.auction_state.trading_completed === true
    ) {
      return { success: false, error: 'Trading is only unlocked during Stage 3 after Round 1 and Round 2 complete.' };
    }

    if (room.auction_state.stage_ends_at && Date.now() >= room.auction_state.stage_ends_at) {
      this.concludeTradingWindow(room, 'Trading window deadline reached.');
      return { success: false, error: 'Trading deadline has expired.' };
    }

    const sender = room.participants.get(senderId);
    const target = room.participants.get(targetId);

    if (!sender || !target || !sender.franchise || !target.franchise) {
      return { success: false, error: 'Both participants must possess valid franchises' };
    }
    if (senderId === targetId) {
      return { success: false, error: 'Cannot trade with yourself' };
    }

    const offeredItem = sender.squad.find(s => s.player_id === offeredPlayerId);
    const requestedItem = target.squad.find(s => s.player_id === requestedPlayerId);

    if (!offeredItem) {
      return { success: false, error: 'You do not own the offered player' };
    }
    if (!requestedItem) {
      return { success: false, error: 'Target manager does not own the requested player' };
    }

    const isMiniAuction =
      resolveRoomAuctionFormat({
        settingsSportType: room.settings.sport_type,
        settingsAuctionFormat: room.settings.auction_format,
        roomCode: room.room_code,
      }) === 'IPL_2027_MINI' && Boolean(room.mini_auction_state);
    if (isMiniAuction && room.mini_auction_state) {
      const miniCheck = validateMiniAuctionTradeSwap(
        room.mini_auction_state,
        sender,
        target,
        offeredItem.player,
        requestedItem.player
      );
      if (!miniCheck.valid) {
        return { success: false, error: miniCheck.reason || 'Trade violates Mini Auction squad rules' };
      }
    }

    // Check if either player is already involved in a pending trade
    for (const trade of room.pending_trades.values()) {
      if (
        trade.status === 'pending' &&
        (trade.offered_player.id === offeredPlayerId ||
          trade.offered_player.id === requestedPlayerId ||
          trade.requested_player.id === offeredPlayerId ||
          trade.requested_player.id === requestedPlayerId)
      ) {
        return { success: false, error: 'One of the players is already involved in a pending trade offer' };
      }
    }

    const tradeOffer: TradeOffer = {
      id: `trade-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      room_code: room.room_code,
      sender_id: sender.id,
      sender_name: sender.display_name,
      sender_franchise: sender.franchise,
      receiver_id: target.id,
      receiver_name: target.display_name,
      receiver_franchise: target.franchise,
      offered_player: offeredItem.player,
      requested_player: requestedItem.player,
      status: 'pending',
      timestamp: Date.now(),
    };

    room.pending_trades.set(tradeOffer.id, tradeOffer);

    if (target.socket_id) {
      this.io.to(target.socket_id).emit('trade_offer_received', tradeOffer);
    }

    this.addCommentary(
      room,
      `Trade proposed: ${sender.franchise.short_code} offered ${offeredItem.player.name} to ${target.franchise.short_code} for ${requestedItem.player.name}`,
      'trade'
    );

    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'trade_proposed').catch(() => { });
    return { success: true, offer: tradeOffer };
  }

  public respondTrade(
    roomCode: string,
    receiverId: string,
    tradeId: string,
    action: 'accept' | 'reject' | 'counter',
    counterPlayerId?: string
  ): { success: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found' };
    if (this.isRoomTerminated(room)) {
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (this.isMiniAuctionRoom(room)) {
      return { success: false, error: 'Trade Window is disabled for IPL 2027 Mini Auction.' };
    }

    if (
      room.stage !== 'trading_window' ||
      room.auction_state.phase !== 'trading' ||
      room.auction_state.trading_completed === true
    ) {
      return { success: false, error: 'Trading window is not active.' };
    }

    if (room.auction_state.stage_ends_at && Date.now() >= room.auction_state.stage_ends_at) {
      this.concludeTradingWindow(room, 'Trading window deadline reached.');
      return { success: false, error: 'Trading deadline has expired.' };
    }

    const trade = room.pending_trades.get(tradeId);
    if (!trade) return { success: false, error: 'Trade offer not found' };

    if (trade.status !== 'pending' && trade.status !== 'countered') {
      return { success: false, error: `Trade offer is already ${trade.status}` };
    }

    if (trade.receiver_id !== receiverId && trade.sender_id !== receiverId) {
      return { success: false, error: 'Unauthorized to respond to this trade' };
    }

    // Mutual consent: the sender cannot unilaterally accept their own pending trade proposal
    if (action === 'accept' && trade.receiver_id !== receiverId) {
      return { success: false, error: 'Mutual consent required: only the receiving manager can accept this trade.' };
    }

    if (action === 'reject') {
      trade.status = 'rejected';
      this.io.to(room.room_code).emit('trade_offer_updated', trade);
      this.addCommentary(
        room,
        `Trade declined: ${trade.receiver_franchise.short_code} declined offer from ${trade.sender_franchise.short_code}`,
        'trade'
      );
      this.broadcastState(room);
      this.saveRoomSnapshot(room.room_code, 'trade_rejected').catch(() => { });
      return { success: true };
    }

    if (action === 'counter' && counterPlayerId) {
      const counterPlayer =
        room.settings.sport_type === 'PKL'
          ? getPklPlayerById(counterPlayerId)
          : room.settings.auction_format === 'IPL_2027_MINI'
            ? getMini2027PlayerById(counterPlayerId)
            : getPlayerById(counterPlayerId);
      if (!counterPlayer) return { success: false, error: 'Invalid counter player' };
      trade.status = 'countered';
      trade.counter_player = counterPlayer;
      this.io.to(room.room_code).emit('trade_offer_updated', trade);
      this.broadcastState(room);
      this.saveRoomSnapshot(room.room_code, 'trade_countered').catch(() => { });
      return { success: true };
    }

    if (action === 'accept') {
      const sender = room.participants.get(trade.sender_id);
      const target = room.participants.get(trade.receiver_id);
      if (!sender || !target) return { success: false, error: 'Participants no longer exist' };

      const senderItemIdx = sender.squad.findIndex(s => s.player_id === trade.offered_player.id);
      const targetItemIdx = target.squad.findIndex(s => s.player_id === trade.requested_player.id);

      if (senderItemIdx === -1 || targetItemIdx === -1) {
        trade.status = 'cancelled';
        this.io.to(room.room_code).emit('trade_offer_updated', trade);
        return { success: false, error: 'Player ownership changed; trade invalidated.' };
      }

      const isMiniAuction =
        resolveRoomAuctionFormat({
          settingsSportType: room.settings.sport_type,
          settingsAuctionFormat: room.settings.auction_format,
          roomCode: room.room_code,
        }) === 'IPL_2027_MINI' && Boolean(room.mini_auction_state);
      if (isMiniAuction && room.mini_auction_state) {
        const execResult = executeMiniAuctionTradeSwap(
          room.mini_auction_state,
          sender,
          target,
          sender.squad[senderItemIdx].player,
          target.squad[targetItemIdx].player
        );
        if (!execResult.success) {
          return { success: false, error: execResult.reason || 'Trade violates Mini Auction squad rules' };
        }
      } else {
        // Execute atomic swap
        const [swappedFromSender] = sender.squad.splice(senderItemIdx, 1);
        const [swappedFromTarget] = target.squad.splice(targetItemIdx, 1);

        sender.squad.push({
          player_id: swappedFromTarget.player_id,
          player: swappedFromTarget.player,
          bought_for: swappedFromSender.bought_for,
          timestamp: Date.now(),
        });

        target.squad.push({
          player_id: swappedFromSender.player_id,
          player: swappedFromSender.player,
          bought_for: swappedFromTarget.bought_for,
          timestamp: Date.now(),
        });
      }

      trade.status = 'accepted';

      // Cancel other pending offers involving either player
      for (const other of room.pending_trades.values()) {
        if (
          other.id !== trade.id &&
          other.status === 'pending' &&
          (other.offered_player.id === trade.offered_player.id ||
            other.offered_player.id === trade.requested_player.id ||
            other.requested_player.id === trade.offered_player.id ||
            other.requested_player.id === trade.requested_player.id)
        ) {
          other.status = 'cancelled';
        }
      }

      const txRecord: TradeTransaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        room_code: room.room_code,
        team_a_name: sender.display_name,
        team_a_short: sender.franchise?.short_code || 'T1',
        player_a: trade.offered_player,
        team_b_name: target.display_name,
        team_b_short: target.franchise?.short_code || 'T2',
        player_b: trade.requested_player,
        timestamp: Date.now(),
      };

      room.completed_trades.push(txRecord);
      this.refreshParticipantMetrics(room);

      this.addCommentary(
        room,
        `🤝 TRADE COMPLETED! ${txRecord.team_a_short} swapped ${txRecord.player_a.name} with ${txRecord.team_b_short} for ${txRecord.player_b.name}!`,
        'trade'
      );

      this.io.to(room.room_code).emit('trade_executed', {
        trade: txRecord,
        team_a_squad: sender.squad,
        team_b_squad: target.squad,
      });

      this.broadcastState(room);
      this.saveRoomSnapshot(room.room_code, 'trade_executed').catch(() => { });
      return { success: true };
    }

    return { success: false, error: 'Unsupported trade action' };
  }

  public cancelTrade(roomCode: string, senderId: string, tradeId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, senderId);
      return false;
    }
    if (this.isMiniAuctionRoom(room)) {
      return false;
    }

    const trade = room.pending_trades.get(tradeId);
    if (!trade || trade.sender_id !== senderId) return false;

    trade.status = 'cancelled';
    this.io.to(room.room_code).emit('trade_offer_updated', trade);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  // =========================================================================
  // PLAYING XI SELECTION & SUBMISSION
  // =========================================================================

  public savePlayingXIDraft(
    roomCode: string,
    participantId: string,
    draft: Partial<PlayingXISubmission>
  ): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, participantId);
      return false;
    }

    const participant = room.participants.get(participantId);
    if (!participant || !participant.franchise) return false;

    const existing = room.playing_xi_submissions.get(participantId);
    const updated: PlayingXISubmission = {
      participant_id: participant.id,
      display_name: participant.display_name,
      franchise: participant.franchise,
      players: draft.players || existing?.players || [],
      batting_order: draft.batting_order || existing?.batting_order || [],
      wicketkeeper_id: draft.wicketkeeper_id || existing?.wicketkeeper_id || '',
      captain_id: draft.captain_id || existing?.captain_id,
      substitutes: draft.substitutes || existing?.substitutes || [],
      is_submitted: false,
    };

    room.playing_xi_submissions.set(participantId, updated);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public submitPlayingXI(
    roomCode: string,
    participantId: string,
    submission: PlayingXISubmission
  ): { success: boolean; error?: string; scoreBreakdown?: PlayingXIScoreBreakdown } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, error: 'Room not found' };
    if (this.isRoomTerminated(room)) {
      return { success: false, error: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }

    const participant = room.participants.get(participantId);
    if (!participant || !participant.franchise) {
      return { success: false, error: 'Must belong to an active franchise' };
    }

    const isPkl = room.settings.sport_type === 'PKL';
    const requiredLineupSize = isPkl ? 7 : 11;
    const maxOverseas = isPkl ? 2 : 4;
    const lineupLabel = isPkl ? 'Starting 7' : 'Playing XI';

    const existingSub = room.playing_xi_submissions.get(participantId);
    if (existingSub?.is_submitted || existingSub?.is_locked) {
      return { success: false, error: `${lineupLabel} has already been submitted and locked.` };
    }

    if (!submission.players || submission.players.length !== requiredLineupSize) {
      return { success: false, error: `${lineupLabel} must contain exactly ${requiredLineupSize} players` };
    }

    const ownedIds = new Set(participant.squad.map(s => s.player_id));
    for (const p of submission.players) {
      if (!ownedIds.has(p.id)) {
        return { success: false, error: `Player ${p.name} is not in your current squad.` };
      }
    }

    const overseasCount = submission.players.filter(
      p => p.country !== 'India' && p.nationality !== 'India'
    ).length;
    if (overseasCount > maxOverseas) {
      return {
        success: false,
        error: `${isPkl ? 'PKL' : 'IPL'} overseas limit exceeded: Selected ${overseasCount} overseas players (maximum ${maxOverseas} allowed).`,
      };
    }

    submission.is_submitted = true;
    const scoreBreakdown = calculatePlayingXIScore(submission);
    submission.score = scoreBreakdown.total_score;
    submission.breakdown = scoreBreakdown;

    room.playing_xi_submissions.set(participantId, submission);

    this.addCommentary(
      room,
      `🏏 ${participant.franchise.short_code} finalized and locked their 2026 matchday Playing XI!`,
      'stage'
    );

    this.io.to(room.room_code).emit('playing_xi_updated', submission);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'playing_xi_submitted').catch(() => { });

    // If all active managers have submitted their XI, trigger final recap
    const activeParticipants = Array.from(room.participants.values()).filter(p => p.franchise !== null);
    const allSubmitted = activeParticipants.every(p => room.playing_xi_submissions.get(p.id)?.is_submitted);
    const minParticipants = getMinAuctionParticipants();
    if (allSubmitted && activeParticipants.length >= minParticipants) {
      setTimeout(() => {
        this.completeAuction(room);
      }, 2000);
    }

    return { success: true, scoreBreakdown };
  }

  // =========================================================================
  // AUCTION COMPLETION & MASTER EVALUATION
  // =========================================================================

  public completeAuction(room: RoomRecord) {
    if (this.isRoomTerminated(room)) return;
    this.clearRoomTimers(room);
    room.status = 'completed';
    room.auction_state.status = 'completed';

    room.auction_state.trading_completed = true;
    room.auction_state.stage_ends_at = undefined;
    room.auction_state.stage_duration_seconds = undefined;
    room.auction_state.phase = 'completed';
    room.stage = 'championship_recap';
    room.auction_state.stage = 'championship_recap';

    const participantsList = Array.from(room.participants.values());
    const results = computeAuctionResults(
      room.room_code,
      participantsList,
      room.settings,
      room.all_completed_bids,
      room.completed_trades,
      Array.from(room.playing_xi_submissions.values())
    );
    if (room.settings.auction_format === 'IPL_2027_MINI') {
      results.auction_format = 'IPL_2027_MINI';
      const miniEvaluation = computeMiniAuctionEvaluation({
        roomCode: room.room_code,
        roomName: room.name,
        status: 'completed',
        participants: participantsList,
        miniState: room.mini_auction_state,
        settings: room.settings,
        allCompletedBids: room.all_completed_bids,
        unsoldPool: room.unsold_pool,
        startedAt: room.auction_state.auction_started_at ?? null,
        completedAt: results.completed_at,
      });
      results.mini_evaluation = miniEvaluation;
      results.total_players_auctioned = miniEvaluation.totalPlayersSold;
      results.total_money_spent = miniEvaluation.totalAuctionExpenditureInr;
    }

    room.results = results;
    // Persist results and completed room status immediately, then write the final snapshot
    persistResults(results)
      .catch(err => {
        console.error(`[COMPLETE AUCTION RESULTS ERROR] Room ${room.room_code}:`, err?.message || err);
      })
      .finally(() => {
        this.saveRoomSnapshot(room.room_code, 'auction_completed').catch(err => {
          console.error(`[COMPLETE AUCTION SNAPSHOT ERROR] Room ${room.room_code}:`, err?.message || err);
        });
      });

    this.addCommentary(
      room,
      `🏆 AUCTION CONCLUDED! ${results.awards[0]?.winner_name || 'Champion'} takes the championship crown!`,
      'stage'
    );

    this.io.to(room.room_code).emit('auction_ended', results);
    this.broadcastState(room);
  }

  public kickParticipant(roomCode: string, hostSessionId: string, targetId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.host_session_id !== hostSessionId || hostSessionId === targetId) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, hostSessionId);
      return false;
    }

    const target = room.participants.get(targetId);
    if (!target) return false;

    room.participants.delete(targetId);
    if (target.socket_id) {
      this.io.to(target.socket_id).emit('kicked', 'Removed from room by host');
    }

    this.refreshParticipantMetrics(room);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public transferHost(roomCode: string, currentHostId: string, newHostId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    if (this.isRoomTerminated(room)) {
      this.emitTerminatedRejection(room, currentHostId);
      return false;
    }

    const isCurrentHost = room.host_session_id === currentHostId;
    const isHostAbsent = room.host_disconnect_time && Date.now() - room.host_disconnect_time > 60000;

    if (!isCurrentHost && !isHostAbsent) return false;

    const newHost = room.participants.get(newHostId);
    if (!newHost) return false;

    const oldHost = room.participants.get(room.host_session_id);
    if (oldHost) oldHost.is_host = false;

    newHost.is_host = true;
    room.host_session_id = newHostId;
    room.host_disconnect_time = null;

    this.io.to(room.room_code).emit('host_changed', newHostId);
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'stage_transition').catch(() => { });
    return true;
  }

  public addChatMessage(roomCode: string, message: ChatMessage) {
    const room = this.getRoom(roomCode);
    if (!room || this.isRoomTerminated(room)) return;

    room.chat_messages.push(message);
    if (room.chat_messages.length > 50) {
      room.chat_messages.shift();
    }
    this.io.to(room.room_code).emit('new_chat', message);
  }

  public addReaction(roomCode: string, reaction: Reaction) {
    this.io.to(roomCode).emit('new_reaction', reaction);
  }

  public getPublicState(room: RoomRecord, viewerParticipantId?: string | null): AuctionState {
    const eligibleCount = this.getEligibleBidders(room).length;
    const currentCategory = room.auction_state.current_player
      ? getPlayerCategory(room.auction_state.current_player)
      : (room.pool.length > 0 ? getPlayerCategory(room.pool[0]) : undefined);

      return {
      ...room.auction_state,
      current_category: currentCategory,
      upcoming_players: room.pool.slice(0, 10),
      pass_count: room.auction_state.pass_count ?? room.current_player_passes?.size ?? 0,
      total_eligible_passers: room.auction_state.total_eligible_passers ?? eligibleCount,
      passed_participant_ids: room.auction_state.passed_participant_ids ?? Array.from(room.current_player_passes || []),
      stage: room.stage,
      round2_selection_completed: Boolean(room.auction_state.round2_selection_completed),
      round2_selection:
        room.stage === 'round2_selection' || room.auction_state.phase === 'round2_selection'
          ? this.buildRound2SelectionSummary(room)
          : null,
      elite_challenge: room.elite_challenge
        ? sanitizeEliteChallengeForViewer(room.elite_challenge, viewerParticipantId)
        : null,
      status: room.status || room.auction_state.status,
      termination_reason: room.termination_reason ?? room.auction_state.termination_reason ?? null,
      terminated_at: room.terminated_at ?? room.auction_state.terminated_at ?? null,
      terminated_by_system: room.terminated_by_system ?? room.auction_state.terminated_by_system ?? false,
      server_time: Date.now(),
    };
  }

  public getStateSyncPayload(room: RoomRecord, viewerParticipantId?: string | null) {
    return {
      room_code: room.room_code,
      room_name: room.name,
      settings: room.settings,
      participants: Array.from(room.participants.values()),
      auction_state: this.getPublicState(room, viewerParticipantId),
      pool: room.pool,
      results: room.results,
      trades: room.completed_trades,
      pending_trade_offers: Array.from(room.pending_trades.values()),
      playing_xi_submissions: Array.from(room.playing_xi_submissions.values()),
      commentary: room.commentary_events,
      ...(room.mini_auction_state ? { mini_auction_state: room.mini_auction_state } : {}),
      ...(room.settings.auction_format === 'IPL_2027_MINI'
        ? { mini_lobby_capacity: getMiniAuctionLobbyCapacity(room.participants.values()) }
        : {}),
    };
  }

  public broadcastState(room: RoomRecord) {
    // When a sealed Elite Bid Challenge is active, emit strictly per-participant sanitized payloads
    // so NO client can ever inspect another franchise's sealed bid amount or choice.
    if (
      room.elite_challenge &&
      (room.elite_challenge.status === 'OPEN' || room.elite_challenge.status === 'TIE_BREAKER')
    ) {
      for (const participant of room.participants.values()) {
        if (participant.socket_id) {
          this.io.to(participant.socket_id).emit(
            'state_sync',
            this.getStateSyncPayload(room, participant.id)
          );
        }
      }
      return;
    }
    this.io.to(room.room_code).emit('state_sync', this.getStateSyncPayload(room, null));
  }

  // =========================================================================
  // ELITE BID CHALLENGE (IPL MEGA AUCTION ONLY — SEALED FINAL-OFFER ROUND)
  // =========================================================================

  private emitEliteChallengeToAll(
    room: RoomRecord,
    eventName: 'elite_challenge_opened' | 'elite_challenge_state_sync' | 'elite_challenge_tie_breaker' | 'elite_challenge_results'
  ): void {
    const ch = room.elite_challenge;
    if (!ch) return;
    const now = Date.now();
    for (const participant of room.participants.values()) {
      if (participant.socket_id) {
        this.io.to(participant.socket_id).emit(
          eventName,
          sanitizeEliteChallengeForViewer(ch, participant.id, now)
        );
      }
    }
  }

  public sendEliteChallengeSyncToParticipant(roomCode: string, sessionId: string): EliteBidChallengePublicState | null {
    const room = this.getRoom(roomCode);
    if (!room) return null;
    const participant = room.participants.get(sessionId);
    const payload = room.elite_challenge
      ? sanitizeEliteChallengeForViewer(room.elite_challenge, sessionId, Date.now())
      : null;
    if (participant?.socket_id) {
      this.io.to(participant.socket_id).emit('elite_challenge_state_sync', payload);
    }
    return payload;
  }

  private persistEliteChallengeRow(challenge: EliteBidChallengeServerState): void {
    const client = db as any;
    if (!client?.eliteBidChallenge?.upsert) return;
    client.eliteBidChallenge
      .upsert({
        where: { challenge_id: challenge.challenge_id },
        create: {
          challenge_id: challenge.challenge_id,
          room_code: challenge.room_code,
          player_id: challenge.player_id,
          status: challenge.status,
          trigger_live_bid: BigInt(challenge.trigger_live_bid),
          original_bidder_id: challenge.original_bidder_id,
          floor_bid: BigInt(challenge.floor_bid),
          tie_breaker_round: challenge.tie_breaker_round,
          started_at: new Date(challenge.started_at),
          deadline_at: new Date(challenge.deadline_at),
          winner_participant_id: challenge.winner_participant_id,
          winner_franchise_code: challenge.winner_franchise_code,
          winning_amount: challenge.winning_amount !== null ? BigInt(challenge.winning_amount) : null,
          resolved_at: challenge.resolved_at ? new Date(challenge.resolved_at) : null,
        },
        update: {
          status: challenge.status,
          floor_bid: BigInt(challenge.floor_bid),
          tie_breaker_round: challenge.tie_breaker_round,
          deadline_at: new Date(challenge.deadline_at),
          winner_participant_id: challenge.winner_participant_id,
          winner_franchise_code: challenge.winner_franchise_code,
          winning_amount: challenge.winning_amount !== null ? BigInt(challenge.winning_amount) : null,
          resolved_at: challenge.resolved_at ? new Date(challenge.resolved_at) : null,
        },
      })
      .catch(() => { });
  }

  private persistEliteSubmissionRow(
    challenge: EliteBidChallengeServerState,
    sub: EliteBidSubmissionRecord
  ): void {
    const client = db as any;
    if (!client?.eliteBidSubmission?.upsert) return;
    client.eliteBidSubmission
      .upsert({
        where: {
          challenge_id_participant_id_round_number: {
            challenge_id: challenge.challenge_id,
            participant_id: sub.participant_id,
            round_number: sub.round_number,
          },
        },
        create: {
          challenge_id: challenge.challenge_id,
          room_code: challenge.room_code,
          player_id: challenge.player_id,
          participant_id: sub.participant_id,
          franchise_id: sub.franchise_id,
          franchise_name: sub.franchise_name,
          franchise_code: sub.franchise_code,
          round_number: sub.round_number,
          submission_type: sub.submission_type,
          amount: sub.amount !== null ? BigInt(sub.amount) : null,
          is_valid: sub.is_valid,
          submitted_at: new Date(sub.submitted_at),
        },
        update: {
          submission_type: sub.submission_type,
          amount: sub.amount !== null ? BigInt(sub.amount) : null,
          is_valid: sub.is_valid,
          submitted_at: new Date(sub.submitted_at),
        },
      })
      .catch(() => { });
  }

  private startEliteChallengeTimerLoop(room: RoomRecord): void {
    if (room.elite_challenge_timer_handle) {
      clearInterval(room.elite_challenge_timer_handle);
      room.elite_challenge_timer_handle = null;
    }

    room.elite_challenge_timer_handle = setInterval(() => {
      const ch = room.elite_challenge;
      if (!ch || (ch.status !== 'OPEN' && ch.status !== 'TIE_BREAKER')) {
        if (room.elite_challenge_timer_handle) {
          clearInterval(room.elite_challenge_timer_handle);
          room.elite_challenge_timer_handle = null;
        }
        return;
      }

      const now = Date.now();
      const remainingMs = Math.max(0, ch.deadline_at - now);
      const remainingSec = Math.ceil(remainingMs / 1000);

      this.io.to(room.room_code).emit('elite_challenge_tick', {
        challenge_id: ch.challenge_id,
        remaining_ms: remainingMs,
        remaining_seconds: remainingSec,
        server_time: now,
      });

      if (remainingMs <= 0) {
        if (room.elite_challenge_timer_handle) {
          clearInterval(room.elite_challenge_timer_handle);
          room.elite_challenge_timer_handle = null;
        }
        this.settleEliteChallenge(room.room_code);
      }
    }, 250);
  }

  public openEliteBidChallenge(
    room: RoomRecord,
    player: Player,
    triggerLiveBid: number,
    originalBidderId: string | null,
    durationMs: number = ELITE_CHALLENGE_DEFAULT_DURATION_MS
  ): boolean {
    if (!isEliteBidChallengeEligible(room.settings)) return false;
    if (room.elite_challenge_triggered_ids.has(player.id)) return false;
    if (
      room.elite_challenge &&
      (room.elite_challenge.status === 'OPEN' || room.elite_challenge.status === 'TIE_BREAKER')
    ) {
      return false;
    }

    // Pause normal bidding immediately
    if (room.timer_handle) {
      clearInterval(room.timer_handle);
      room.timer_handle = null;
    }

    const now = Date.now();
    const eligibleIds = this.getEligibleBidders(room).map(p => p.id);
    const challenge: EliteBidChallengeServerState = {
      challenge_id: `elite-${room.room_code}-${player.id}-${now}`,
      room_code: room.room_code,
      player_id: player.id,
      player,
      status: 'OPEN',
      trigger_live_bid: triggerLiveBid,
      original_bidder_id: originalBidderId,
      floor_bid: triggerLiveBid,
      tie_breaker_round: 0,
      started_at: now,
      deadline_at: now + durationMs,
      duration_ms: durationMs,
      eligible_participant_ids: eligibleIds,
      submissions: {},
      round_history: [],
      winner_participant_id: null,
      winner_franchise_name: null,
      winner_franchise_code: null,
      winner_franchise_color: null,
      winning_amount: null,
      resolution_reason: null,
      tied_franchise_codes: [],
    };

    room.elite_challenge_triggered_ids.add(player.id);
    room.elite_challenge = challenge;
    room.auction_state.phase = 'elite_challenge';
    room.auction_state.timer_ends_at = challenge.deadline_at;
    room.closing_warning_bid_key = null;

    this.addCommentary(
      room,
      `⚡ ELITE BID CHALLENGE! ${player.name} crossed ₹18 Cr (${formatCurrency(triggerLiveBid)}). Sealed final-offer round is open for ${Math.round(durationMs / 1000)}s!`,
      'bidding_war'
    );

    this.persistEliteChallengeRow(challenge);
    this.emitEliteChallengeToAll(room, 'elite_challenge_opened');
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'elite_challenge_opened').catch(() => { });
    this.startEliteChallengeTimerLoop(room);
    return true;
  }

  public submitEliteOffer(
    roomCode: string,
    sessionId: string,
    rawAmount: number
  ): { success: boolean; reason?: string; submission?: EliteBidSubmissionRecord } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, reason: 'Room not found.' };
    if (this.isRoomTerminated(room)) {
      return { success: false, reason: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (!isEliteBidChallengeEligible(room.settings)) {
      return { success: false, reason: 'Elite Bid Challenge is only available in IPL Mega Auction.' };
    }
    const ch = room.elite_challenge;
    if (!ch) return { success: false, reason: 'No active Elite Bid Challenge.' };

    const participant = room.participants.get(sessionId);
    if (!participant) return { success: false, reason: 'Participant not found.' };

    const now = Date.now();
    const validation = validateEliteOfferSubmission({
      challenge: ch,
      participant,
      settings: room.settings,
      rawAmount,
      now,
      allowEdit: true,
    });

    if (!validation.valid || !validation.normalizedAmount) {
      if (participant.socket_id) {
        this.io.to(participant.socket_id).emit('error_message', {
          message: validation.reason || 'Invalid Elite Bid offer.',
          code: 'ELITE_OFFER_REJECTED',
        });
      }
      return { success: false, reason: validation.reason };
    }

    const teamName = participant.team_name || participant.franchise?.name || participant.display_name;
    const teamCode = participant.team_short_code || participant.franchise?.short_code || deriveTeamShortCode(teamName);
    const teamColor = participant.team_color || participant.franchise?.color || '#D6B65D';

    const sub: EliteBidSubmissionRecord = {
      participant_id: participant.id,
      franchise_id: participant.franchise?.id || null,
      franchise_name: teamName,
      franchise_code: teamCode,
      franchise_color: teamColor,
      round_number: ch.tie_breaker_round,
      submission_type: 'FINAL_OFFER',
      amount: validation.normalizedAmount,
      is_valid: true,
      submitted_at: now,
    };

    ch.submissions[participant.id] = sub;
    this.persistEliteSubmissionRow(ch, sub);

    const sanitizedForSubmitter = sanitizeEliteChallengeForViewer(ch, participant.id, now);
    if (participant.socket_id) {
      this.io.to(participant.socket_id).emit('elite_challenge_submission_ack', {
        challenge_id: ch.challenge_id,
        submission_type: 'FINAL_OFFER',
        amount: sub.amount,
        submitted_at: now,
        state: sanitizedForSubmitter,
      });
    }

    // Broadcast ONLY non-sensitive progress counts to room (zero amounts/choices leaked!)
    this.io.to(room.room_code).emit('elite_challenge_status_updated', {
      challenge_id: ch.challenge_id,
      responded_count: sanitizedForSubmitter.responded_count,
      total_eligible_count: sanitizedForSubmitter.total_eligible_count,
      server_time: now,
    });

    this.saveRoomSnapshot(room.room_code, 'elite_offer_submitted').catch(() => { });
    return { success: true, submission: sub };
  }

  public submitElitePass(
    roomCode: string,
    sessionId: string
  ): { success: boolean; reason?: string; submission?: EliteBidSubmissionRecord } {
    const room = this.getRoom(roomCode);
    if (!room) return { success: false, reason: 'Room not found.' };
    if (this.isRoomTerminated(room)) {
      return { success: false, reason: `${AUCTION_TERMINATED_ERROR}: This auction has been terminated.` };
    }
    if (!isEliteBidChallengeEligible(room.settings)) {
      return { success: false, reason: 'Elite Bid Challenge is only available in IPL Mega Auction.' };
    }
    const ch = room.elite_challenge;
    if (!ch || (ch.status !== 'OPEN' && ch.status !== 'TIE_BREAKER')) {
      return { success: false, reason: 'No active Elite Bid Challenge accepting submissions.' };
    }

    const now = Date.now();
    if (now > ch.deadline_at) {
      return { success: false, reason: 'Submission deadline has expired.' };
    }

    const participant = room.participants.get(sessionId);
    if (!participant || participant.is_spectator || participant.role === 'spectator') {
      return { success: false, reason: 'Spectators cannot pass in Elite Bid Challenge.' };
    }
    if (!ch.eligible_participant_ids.includes(participant.id)) {
      return { success: false, reason: 'Your franchise is not eligible for this challenge round.' };
    }
    if (ch.submissions[participant.id]?.submission_type === 'PASS') {
      return { success: false, reason: 'You have already passed this challenge.' };
    }

    const teamName = participant.team_name || participant.franchise?.name || participant.display_name;
    const teamCode = participant.team_short_code || participant.franchise?.short_code || deriveTeamShortCode(teamName);
    const teamColor = participant.team_color || participant.franchise?.color || '#D6B65D';

    const sub: EliteBidSubmissionRecord = {
      participant_id: participant.id,
      franchise_id: participant.franchise?.id || null,
      franchise_name: teamName,
      franchise_code: teamCode,
      franchise_color: teamColor,
      round_number: ch.tie_breaker_round,
      submission_type: 'PASS',
      amount: null,
      is_valid: true,
      submitted_at: now,
    };

    ch.submissions[participant.id] = sub;
    this.persistEliteSubmissionRow(ch, sub);

    const sanitizedForSubmitter = sanitizeEliteChallengeForViewer(ch, participant.id, now);
    if (participant.socket_id) {
      this.io.to(participant.socket_id).emit('elite_challenge_submission_ack', {
        challenge_id: ch.challenge_id,
        submission_type: 'PASS',
        amount: null,
        submitted_at: now,
        state: sanitizedForSubmitter,
      });
    }

    this.io.to(room.room_code).emit('elite_challenge_status_updated', {
      challenge_id: ch.challenge_id,
      responded_count: sanitizedForSubmitter.responded_count,
      total_eligible_count: sanitizedForSubmitter.total_eligible_count,
      server_time: now,
    });

    this.saveRoomSnapshot(room.room_code, 'elite_pass_submitted').catch(() => { });
    return { success: true, submission: sub };
  }

  public settleEliteChallenge(
    roomCode: string,
    options: { tieBreakerDurationMs?: number; revealDelayMs?: number } = {}
  ): 'winner' | 'tie_breaker' | 'resumed' | 'noop' {
    const room = this.getRoom(roomCode);
    if (!room) return 'noop';
    const ch = room.elite_challenge;
    if (!ch || room.is_settling_elite_challenge) return 'noop';
    if (ch.status !== 'OPEN' && ch.status !== 'TIE_BREAKER') return 'noop';

    room.is_settling_elite_challenge = true;
    try {
      if (room.elite_challenge_timer_handle) {
        clearInterval(room.elite_challenge_timer_handle);
        room.elite_challenge_timer_handle = null;
      }

      const now = Date.now();
      this.io.to(room.room_code).emit('elite_challenge_closed', {
        challenge_id: ch.challenge_id,
        player_id: ch.player_id,
        closed_at: now,
      });

      const evaluation = evaluateEliteChallengeRound(ch, room.participants, room.settings);
      ch.round_history.push({
        round_number: ch.tie_breaker_round,
        floor_bid: ch.floor_bid,
        results: evaluation.results,
        closed_at: now,
      });
      ch.results = evaluation.results;

      // CASE 1: TIE — Launch Sudden-Death Tie-Breaker (up to max round cap!)
      if (evaluation.outcome === 'TIE') {
        if (ch.tie_breaker_round < ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS) {
          const tbDuration = options.tieBreakerDurationMs ?? ELITE_CHALLENGE_TIE_BREAKER_DURATION_MS;
          const tiedCodes = evaluation.tiedParticipantIds.map(id => {
            const p = room.participants.get(id);
            return p?.team_short_code || p?.franchise?.short_code || p?.display_name || id;
          });

          ch.tie_breaker_round += 1;
          ch.status = 'TIE_BREAKER';
          ch.floor_bid = evaluation.tiedAmount;
          ch.eligible_participant_ids = [...evaluation.tiedParticipantIds];
          ch.submissions = {};
          ch.started_at = now;
          ch.deadline_at = now + tbDuration;
          ch.duration_ms = tbDuration;
          ch.tied_franchise_codes = tiedCodes;

          this.addCommentary(
            room,
            `⚔️ TIE-BREAKER ROUND ${ch.tie_breaker_round}! ${tiedCodes.join(' vs ')} tied at ${formatCurrency(evaluation.tiedAmount)}. New sealed offers open for ${Math.round(tbDuration / 1000)}s!`,
            'bidding_war'
          );

          this.persistEliteChallengeRow(ch);
          this.emitEliteChallengeToAll(room, 'elite_challenge_tie_breaker');
          this.broadcastState(room);
          this.saveRoomSnapshot(room.room_code, 'elite_tie_breaker').catch(() => { });
          this.startEliteChallengeTimerLoop(room);
          return 'tie_breaker';
        }

        // Loop breaker reached — safely resume normal bidding from original live state!
        return this.resumeFromEliteChallenge(
          room,
          ch,
          `Tie-breaker reached maximum ${ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS} rounds without a single winner. Resuming normal live bidding at ${formatCurrency(ch.trigger_live_bid)}.`,
          now,
          options.revealDelayMs ?? 3500
        );
      }

      // CASE 2: ALL PASS / NO VALID OFFERS — Resume normal bidding without UNSOLD or deduction
      if (evaluation.outcome === 'ALL_PASS') {
        const msg =
          ch.tie_breaker_round > 0
            ? `All tied franchises passed in tie-breaker round ${ch.tie_breaker_round}. Resuming normal bidding at ${formatCurrency(ch.trigger_live_bid)}.`
            : `All franchises passed Elite Bid Challenge. Resuming normal bidding at ${formatCurrency(ch.trigger_live_bid)}.`;
        return this.resumeFromEliteChallenge(room, ch, msg, now, options.revealDelayMs ?? 3500);
      }

      // CASE 3: SINGLE HIGHEST VALID OFFER — Atomic award & single deduction!
      const winner = room.participants.get(evaluation.winnerId);
      const player = ch.player;
      if (!winner || !player) {
        return this.resumeFromEliteChallenge(
          room,
          ch,
          `Winning franchise unavailable. Resuming normal live bidding at ${formatCurrency(ch.trigger_live_bid)}.`,
          now,
          options.revealDelayMs ?? 3500
        );
      }

      // Double-check player not already sold
      const alreadySold =
        room.all_completed_bids.some(b => b.player_id === player.id) ||
        Array.from(room.participants.values()).some(p => p.squad.some(s => s.player_id === player.id));
      if (alreadySold) {
        return 'noop';
      }

      const finalPrice = evaluation.amount;
      winner.purse_remaining -= finalPrice;
      winner.squad.push({
        player_id: player.id,
        player,
        bought_for: finalPrice,
        purchase_price: finalPrice,
        timestamp: now,
      });

      const winName = winner.team_name || winner.franchise?.name || winner.display_name;
      const winCode = winner.team_short_code || winner.franchise?.short_code || deriveTeamShortCode(winName);
      const winColor = winner.team_color || winner.franchise?.color || '#D6B65D';

      ch.status = 'SETTLED';
      ch.winner_participant_id = winner.id;
      ch.winner_franchise_name = winName;
      ch.winner_franchise_code = winCode;
      ch.winner_franchise_color = winColor;
      ch.winning_amount = finalPrice;
      ch.resolution_reason = `Highest sealed offer wins (${formatCurrency(finalPrice)}).`;
      ch.resolved_at = now;

      room.auction_state.current_bid = finalPrice;
      room.auction_state.current_bidder_id = winner.id;
      room.auction_state.phase = 'sold';
      room.auction_state.sold_count++;
      room.all_completed_bids.push({
        player_id: player.id,
        player,
        bids_count: (room.current_player_bid_count || room.auction_state.bids.length) + 1,
        final_price: finalPrice,
        winner_id: winner.id,
        round_number: room.auction_state.round_number || 1,
        sequence_number: room.all_completed_bids.length + 1,
        timestamp: now,
      });

      this.refreshParticipantMetrics(room);
      this.addCommentary(
        room,
        `🏆 ELITE BID CHALLENGE WINNER! ${winName} (${winCode}) wins ${player.name} with sealed offer ${formatCurrency(finalPrice)}!`,
        'record'
      );

      this.persistEliteChallengeRow(ch);
      this.emitEliteChallengeToAll(room, 'elite_challenge_results');
      this.io.to(room.room_code).emit('elite_challenge_winner', {
        challenge_id: ch.challenge_id,
        player,
        winner,
        amount: finalPrice,
        results: evaluation.results,
      });
      this.io.to(room.room_code).emit('player_sold', {
        player,
        winner,
        price: finalPrice,
        auction_state: this.getPublicState(room),
      });
      this.broadcastState(room);
      this.saveRoomSnapshot(room.room_code, 'elite_challenge_settled').catch(() => { });

      const delay = options.revealDelayMs ?? 6000;
      if (room.elite_challenge_reveal_handle) {
        clearTimeout(room.elite_challenge_reveal_handle);
      }
      room.elite_challenge_reveal_handle = setTimeout(() => {
        room.elite_challenge_reveal_handle = null;
        if (room.auction_state.phase === 'sold' && room.elite_challenge?.challenge_id === ch.challenge_id) {
          room.elite_challenge = null;
          this.nextPlayer(room);
        }
      }, delay);

      return 'winner';
    } finally {
      room.is_settling_elite_challenge = false;
    }
  }

  private resumeFromEliteChallenge(
    room: RoomRecord,
    ch: EliteBidChallengeServerState,
    reason: string,
    now: number,
    revealDelayMs: number
  ): 'resumed' {
    ch.status = 'RESUMED';
    ch.resolution_reason = reason;
    ch.resolved_at = now;

    this.addCommentary(room, `↩️ ${reason}`, 'stage');
    this.persistEliteChallengeRow(ch);
    this.emitEliteChallengeToAll(room, 'elite_challenge_results');

    // Restore original live auction state without UNSOLD or purse deduction
    room.auction_state.current_bid = ch.trigger_live_bid;
    room.auction_state.current_bidder_id = ch.original_bidder_id;
    room.auction_state.phase = 'bidding';
    const durationMs = room.settings.timer_seconds * 1000;
    room.auction_state.timer_ends_at = now + durationMs;
    room.auction_state.is_paused = false;

    this.io.to(room.room_code).emit('elite_challenge_resumed', {
      challenge_id: ch.challenge_id,
      player_id: ch.player_id,
      original_bid: ch.trigger_live_bid,
      original_bidder_id: ch.original_bidder_id,
      reason,
      auction_state: this.getPublicState(room),
    });
    this.broadcastState(room);
    this.saveRoomSnapshot(room.room_code, 'elite_challenge_resumed').catch(() => { });
    this.startTimerLoop(room);

    if (room.elite_challenge_reveal_handle) {
      clearTimeout(room.elite_challenge_reveal_handle);
    }
    room.elite_challenge_reveal_handle = setTimeout(() => {
      room.elite_challenge_reveal_handle = null;
      if (room.elite_challenge?.challenge_id === ch.challenge_id && room.elite_challenge.status === 'RESUMED') {
        room.elite_challenge = null;
        this.broadcastState(room);
      }
    }, Math.max(0, revealDelayMs));

    return 'resumed';
  }

  // =========================================================================
  // DATABASE PERSISTENCE & RESTORATION (IN-FLIGHT STATE ENGINE)
  // =========================================================================

  public async saveRoomSnapshot(roomCode: string, reason = 'state_update'): Promise<boolean> {
    const code = roomCode.toUpperCase();
    const room = this.getRoom(code);
    if (!room) return false;

    // Serialize snapshot execution per room code to eliminate concurrent database collisions
    const previousPromise = this.snapshotQueue.get(code) || Promise.resolve(true);
    const executeSnapshot = async (): Promise<boolean> => {
      const currentRoom = this.getRoom(code);
      if (!currentRoom) return false;

      const serializedParticipants: Participant[] = Array.from(currentRoom.participants.values()).map(p => ({
        ...p,
        socket_id: undefined,
        is_connected: false,
      }));

      const stateData: SerializedRoomState = {
        room_code: currentRoom.room_code,
        name: currentRoom.name,
        host_session_id: currentRoom.host_session_id,
        host_disconnect_time: currentRoom.host_disconnect_time,
        status: currentRoom.status || (currentRoom.auction_state.phase === 'terminated' ? 'terminated' : currentRoom.auction_state.phase === 'completed' ? 'completed' : currentRoom.auction_state.phase === 'lobby' ? 'lobby' : 'live'),
        termination_reason: currentRoom.termination_reason ?? null,
        terminated_at: currentRoom.terminated_at ?? null,
        terminated_by_system: Boolean(currentRoom.terminated_by_system),
        settings: currentRoom.settings,
        participants: serializedParticipants,
        auction_state: {
          ...currentRoom.auction_state,
          server_time: Date.now(),
        },
        pool: currentRoom.pool,
        unsold_pool: currentRoom.unsold_pool,
        all_completed_bids: currentRoom.all_completed_bids,
        results: currentRoom.results,
        stage: currentRoom.stage,
        pending_trades: Array.from(currentRoom.pending_trades.values()),
        completed_trades: currentRoom.completed_trades,
        playing_xi_submissions: Array.from(currentRoom.playing_xi_submissions.values()),
        commentary_events: currentRoom.commentary_events.slice(-50),
        mini_auction_state: currentRoom.mini_auction_state ?? null,
        round2_selections: Array.from(currentRoom.round2_selections.values()),
        round2_selection_completed: Boolean(currentRoom.auction_state.round2_selection_completed),
        elite_challenge: currentRoom.elite_challenge ?? null,
        elite_challenge_triggered_ids: Array.from(currentRoom.elite_challenge_triggered_ids || []),
        schema_version: 1,
        saved_at: Date.now(),
      };

      return persistRoomSnapshot(stateData);
    };

    const nextPromise = previousPromise.then(executeSnapshot, executeSnapshot);
    this.snapshotQueue.set(code, nextPromise);

    nextPromise.finally(() => {
      if (this.snapshotQueue.get(code) === nextPromise) {
        this.snapshotQueue.delete(code);
      }
    });

    return nextPromise;
  }

  public async restoreRoomFromSnapshot(snapshotOrCode: SerializedRoomState | string): Promise<RoomRecord | null> {
    let snapshot: SerializedRoomState | null = null;
    if (typeof snapshotOrCode === 'string') {
      snapshot = await loadLatestRoomSnapshot(snapshotOrCode);
      if (!snapshot) return null;
    } else {
      snapshot = snapshotOrCode;
    }

    const code = snapshot.room_code.toUpperCase();

    const rawSettings = (snapshot.settings || (snapshot as any).config || {}) as any;
    const resolvedFormat = resolveRoomAuctionFormat({
      settingsSportType: rawSettings.sport_type,
      settingsAuctionFormat: rawSettings.auction_format,
      roomCode: code,
      legacySport: (snapshot as any).sport,
      legacySeason: (snapshot as any).config?.season,
    });
    const isPkl = resolvedFormat === 'PKL';
    const isMini = resolvedFormat === 'IPL_2027_MINI';
    const restoredMiniState = isMini
      ? restoreMiniAuctionState((snapshot as any).mini_auction_state)
      : null;
    const defaultSettings = isPkl ? DEFAULT_PKL_ROOM_SETTINGS : DEFAULT_ROOM_SETTINGS;
    const defaultPoolIds = (
      isPkl
        ? ALL_PKL_PLAYERS
        : isMini
          ? buildMiniAuctionPool(restoredMiniState)
          : ALL_PLAYERS
    ).map(p => p.id);

    const sanitizedSettings: RoomSettings = {
      ...defaultSettings,
      ...rawSettings,
      sport_type: rawSettings.sport_type || (isPkl ? 'PKL' : 'IPL'),
      auction_format: resolvedFormat,
      squad_size: Number(rawSettings.squad_size ?? rawSettings.min_squad_size ?? rawSettings.max_squad_size ?? defaultSettings.squad_size),
      purse: Number(rawSettings.purse ?? rawSettings.total_purse ?? defaultSettings.purse),
      timer_seconds: Number(rawSettings.timer_seconds ?? defaultSettings.timer_seconds),
      order_type: rawSettings.order_type || defaultSettings.order_type,
      accelerated_round: rawSettings.accelerated_round !== undefined ? Boolean(rawSettings.accelerated_round) : defaultSettings.accelerated_round,
      selected_player_ids:
        Array.isArray(rawSettings.selected_player_ids) && rawSettings.selected_player_ids.length > 0
          ? rawSettings.selected_player_ids
          : defaultPoolIds,
    };

    // Rebuild participants Map (enforcing Mini Auction 10-manager & unique-franchise invariants)
    const participants = new Map<string, Participant>();
    const claimedMiniFranchises = new Set<string>();
    let restoredMiniManagerCount = 0;
    if (Array.isArray(snapshot.participants)) {
      for (const p of snapshot.participants) {
        const id = p.id || (p as any).session_id || (p as any).user_id || '';
        if (!id) continue;
        let isSpectator = Boolean(p.is_spectator || (p as any).role === 'spectator');
        let franchise = p.franchise ?? null;
        let teamName = p.team_name || (p as any).team_name || '';
        let teamNameNormalized = p.team_name_normalized || (p as any).team_name_normalized || '';
        let teamShortCode = p.team_short_code || (p as any).team_short_code || (p as any).short_code || '';
        const hasExited = Boolean(p.has_exited);
        const partStatus = p.participation_status || 'ACTIVE';

        if (isMini && !isSpectator && !hasExited && partStatus !== 'EXITED' && partStatus !== 'DISQUALIFIED') {
          if (restoredMiniManagerCount >= MAX_MINI_AUCTION_MANAGERS) {
            isSpectator = true;
            franchise = null;
            teamName = '';
            teamNameNormalized = '';
            teamShortCode = '';
          } else {
            restoredMiniManagerCount += 1;
            if (franchise) {
              const official = getOfficialMiniFranchise(franchise.id || franchise.short_code);
              if (!official || claimedMiniFranchises.has(official.franchiseId)) {
                franchise = null;
                teamName = '';
                teamNameNormalized = '';
                teamShortCode = '';
              } else {
                claimedMiniFranchises.add(official.franchiseId);
                franchise = {
                  id: official.franchiseId,
                  name: official.name,
                  short_code: official.shortCode,
                  color: official.color,
                };
                teamName = official.name;
                teamShortCode = official.shortCode;
              }
            }
          }
        }

        participants.set(id, {
          ...p,
          id,
          room_code: code,
          display_name: (p as any).display_name || (p as any).name || 'Manager',
          team_name: teamName,
          team_name_normalized: teamNameNormalized,
          team_short_code: teamShortCode,
          team_color: p.team_color || (p as any).team_color || '#F7A721',
          franchise,
          purse_remaining: p.purse_remaining ?? (p as any).purse ?? sanitizedSettings.purse,
          squad: Array.isArray(p.squad) ? p.squad : [],
          has_withdrawn_current: Boolean(p.has_withdrawn_current),
          last_active: p.last_active || Date.now(),
          is_host: Boolean(p.is_host),
          is_spectator: isSpectator,
          role: isSpectator ? 'spectator' : (p.role || (p.is_host ? 'host' : 'manager')),
          has_exited: hasExited,
          exited_at: p.exited_at ?? null,
          participation_status: partStatus,
          disqualification_reason: p.disqualification_reason ?? null,
          disqualified_at: p.disqualified_at ?? null,
          is_connected: false,
          socket_id: undefined,
        });
      }
    }

    // Rebuild pending trades Map
    const pending_trades = new Map<string, TradeOffer>();
    if (Array.isArray(snapshot.pending_trades)) {
      for (const t of snapshot.pending_trades) {
        if (t.status === 'pending') {
          pending_trades.set(t.id, t);
        }
      }
    }

    // Rebuild playing XI submissions Map
    const playing_xi_submissions = new Map<string, PlayingXISubmission>();
    if (Array.isArray(snapshot.playing_xi_submissions)) {
      for (const sub of snapshot.playing_xi_submissions) {
        playing_xi_submissions.set(sub.participant_id, sub);
      }
    }

    const current_player_passes = new Set<string>(
      snapshot.auction_state?.passed_participant_ids || snapshot.auction_state?.withdrawn_participant_ids || []
    );

    const rawStage = (snapshot.stage || snapshot.auction_state?.stage || 'main_auction') as WorkflowStage;
    const rawPhase = (snapshot.auction_state?.phase || (snapshot as any).phase || 'lobby') as AuctionPhase;
    const isSnapTerminated =
      rawPhase === 'terminated' ||
      (snapshot as any).status === 'terminated' ||
      snapshot.auction_state?.status === 'terminated';
    const rawStatus = isSnapTerminated
      ? 'terminated'
      : rawPhase === 'completed'
        ? 'completed'
        : rawPhase === 'lobby'
          ? 'lobby'
          : 'live';
    const rawRoundNumber = snapshot.auction_state?.round_number ?? (snapshot as any).round_number ?? 1;
    const snapPool = snapshot.pool || [];
    const snapUnsold = snapshot.unsold_pool || [];

    const hasExplicitR1 = snapshot.auction_state?.round1_completed !== undefined;
    const hasExplicitR2Selection = snapshot.auction_state?.round2_selection_completed !== undefined || (snapshot as any).round2_selection_completed !== undefined;
    const hasExplicitR2 = snapshot.auction_state?.round2_completed !== undefined;
    const inferredR1Done = hasExplicitR1
      ? Boolean(snapshot.auction_state?.round1_completed)
      : rawStage === 'round2_selection' ||
      rawStage === 'unsold_auction' ||
      rawStage === 'squad_evaluation' ||
      rawStage === 'playing_xi_selection' ||
      rawStage === 'playing_xi_evaluation' ||
      rawStage === 'championship_recap' ||
      (rawStage === 'trading_window' && (rawRoundNumber >= 2 || (snapPool.length === 0 && snapUnsold.length === 0)));

    const inferredR2Done = hasExplicitR2
      ? Boolean(snapshot.auction_state?.round2_completed)
      : rawStage === 'squad_evaluation' ||
      rawStage === 'playing_xi_selection' ||
      rawStage === 'playing_xi_evaluation' ||
      rawStage === 'championship_recap' ||
      (rawStage === 'trading_window' && snapPool.length === 0 && snapUnsold.length === 0 && inferredR1Done);

    const inferredR2SelectionDone = hasExplicitR2Selection
      ? Boolean(snapshot.auction_state?.round2_selection_completed ?? (snapshot as any).round2_selection_completed)
      : rawStage === 'unsold_auction' || inferredR2Done;

    // Rebuild Round 2 franchise selections Map from snapshot + DB persistence
    const round2_selections = new Map<string, Round2FranchiseSelectionEntry>();
    if (Array.isArray(snapshot.round2_selections)) {
      for (const sel of snapshot.round2_selections) {
        if (sel?.franchise_id) {
          round2_selections.set(sel.franchise_id.toLowerCase(), {
            ...sel,
            franchise_id: sel.franchise_id.toLowerCase(),
            selected_player_ids: Array.isArray(sel.selected_player_ids) ? [...sel.selected_player_ids] : [],
            selected_count: Array.isArray(sel.selected_player_ids) ? sel.selected_player_ids.length : (sel.selected_count || 0),
            is_confirmed: Boolean(sel.is_confirmed),
            confirmed_at: sel.confirmed_at ?? null,
          });
        }
      }
    }
    if (isMini) {
      try {
        const dbSelections: any[] = await db.round2FranchiseSelection.findMany({ where: { room_code: code } });
        for (const row of dbSelections || []) {
          const fKey = String(row.franchise_id || '').toLowerCase();
          if (!fKey) continue;
          const existing = round2_selections.get(fKey);
          const dbIds = Array.isArray(row.selected_player_ids) ? row.selected_player_ids.map(String) : [];
          const dbConfirmed = Boolean(row.is_confirmed);
          if (!existing || (dbConfirmed && !existing.is_confirmed)) {
            const pMatch = Array.from(participants.values()).find(
              p => p.franchise?.id?.toLowerCase() === fKey
            );
            round2_selections.set(fKey, {
              participant_id: row.participant_id || pMatch?.id || existing?.participant_id || '',
              franchise_id: fKey,
              franchise_name: row.franchise_name || pMatch?.franchise?.name || existing?.franchise_name || fKey.toUpperCase(),
              franchise_short_code: row.franchise_code || pMatch?.franchise?.short_code || existing?.franchise_short_code || fKey.toUpperCase(),
              franchise_color: pMatch?.franchise?.color || existing?.franchise_color || '#F9CD05',
              manager_name: pMatch?.display_name || existing?.manager_name || 'Manager',
              selected_player_ids: dbIds,
              selected_count: dbIds.length,
              is_confirmed: dbConfirmed,
              confirmed_at: row.confirmed_at ? new Date(row.confirmed_at).getTime() : existing?.confirmed_at ?? null,
            });
          }
        }
      } catch { }
    }

    const record: RoomRecord = {
      room_code: code,
      name: snapshot.name || (snapshot as any).config?.name || `Room ${code}`,
      host_session_id: snapshot.host_session_id,
      host_disconnect_time: snapshot.host_disconnect_time,
      status: rawStatus,
      termination_reason: snapshot.termination_reason ?? snapshot.auction_state?.termination_reason ?? null,
      terminated_at: snapshot.terminated_at ?? snapshot.auction_state?.terminated_at ?? null,
      terminated_by_system: snapshot.terminated_by_system ?? snapshot.auction_state?.terminated_by_system ?? false,
      is_terminating: false,
      settings: sanitizedSettings,
      participants,
      chat_messages: [],
      auction_state: {
        ...(snapshot.auction_state || {}),
        room_code: code,
        phase: isSnapTerminated ? 'terminated' : rawPhase,
        status: rawStatus,
        stage: rawStage,
        round_number: rawRoundNumber,
        round1_completed: inferredR1Done,
        round2_selection_completed: inferredR2SelectionDone,
        round2_completed: inferredR2Done,
        trading_started: snapshot.auction_state?.trading_started ?? (rawStage === 'trading_window' && inferredR1Done && inferredR2Done),
        trading_completed: snapshot.auction_state?.trading_completed ?? (rawStage === 'squad_evaluation' || rawStage === 'playing_xi_selection' || rawStage === 'playing_xi_evaluation' || rawStage === 'championship_recap' || rawPhase === 'completed'),
        current_player_index: snapshot.auction_state?.current_player_index ?? (snapshot as any).current_player_index ?? 0,
        current_player: snapshot.auction_state?.current_player || (
          (snapshot as any).current_player_id
            ? (
                getPklPlayerById((snapshot as any).current_player_id) ||
                (isMini ? getMini2027PlayerById((snapshot as any).current_player_id) : undefined) ||
                getPlayerById((snapshot as any).current_player_id) ||
                null
              )
            : null
        ),
        current_bid: snapshot.auction_state?.current_bid ?? (snapshot as any).current_bid ?? 0,
        current_bidder_id: snapshot.auction_state?.current_bidder_id ?? (snapshot as any).highest_bidder_id ?? null,
        timer_seconds: snapshot.auction_state?.timer_seconds ?? sanitizedSettings.timer_seconds,
        timer_ends_at: snapshot.auction_state?.timer_ends_at ?? 0,
        server_time: Date.now(),
        bids: snapshot.auction_state?.bids || [],
        withdrawn_participant_ids: snapshot.auction_state?.withdrawn_participant_ids || [],
        pass_count: snapshot.auction_state?.pass_count ?? current_player_passes.size,
        total_eligible_passers: snapshot.auction_state?.total_eligible_passers ?? 0,
        passed_participant_ids: snapshot.auction_state?.passed_participant_ids ?? Array.from(current_player_passes),
        termination_reason: snapshot.termination_reason ?? snapshot.auction_state?.termination_reason ?? null,
        terminated_at: snapshot.terminated_at ?? snapshot.auction_state?.terminated_at ?? null,
        terminated_by_system: snapshot.terminated_by_system ?? snapshot.auction_state?.terminated_by_system ?? false,
        termination_message: snapshot.auction_state?.termination_message ?? (isSnapTerminated ? ALL_MANAGERS_EXITED_MESSAGE : null),
      },
      pool: snapPool,
      unsold_pool: snapUnsold,
      all_completed_bids: snapshot.all_completed_bids || [],
      results: snapshot.results || null,
      timer_handle: null,
      next_player_handle: null,
      announcement_timeout_handle: null,
      stage_deadline_handle: null,
      client_announcement_completions: new Set(),
      is_processing_bid: false,
      current_player_passes,
      current_player_bid_count: snapshot.auction_state?.bids?.length || 0,
      is_processing_unsold: false,
      stage: rawStage,
      pending_trades,
      completed_trades: snapshot.completed_trades || [],
      playing_xi_submissions,
      commentary_events: snapshot.commentary_events || [],
      mini_auction_state: restoredMiniState,
      round2_selections,
      elite_challenge: (snapshot as any).elite_challenge ?? null,
      elite_challenge_triggered_ids: new Set<string>(
        Array.isArray((snapshot as any).elite_challenge_triggered_ids)
          ? (snapshot as any).elite_challenge_triggered_ids.map(String)
          : []
      ),
      elite_challenge_timer_handle: null,
      elite_challenge_reveal_handle: null,
      is_settling_elite_challenge: false,
    };
    if (isMini && restoredMiniState) {
      for (const p of record.participants.values()) {
        if (p.franchise?.id) {
          syncParticipantWithMiniFranchise(p, restoredMiniState);
        }
      }
      if (
        record.results ||
        record.auction_state.phase === 'completed' ||
        record.stage === 'squad_evaluation' ||
        record.stage === 'playing_xi_evaluation'
      ) {
        const baseResults =
          record.results ||
          computeAuctionResults(
            code,
            Array.from(record.participants.values()),
            record.settings,
            record.all_completed_bids,
            record.completed_trades,
            Array.from(record.playing_xi_submissions.values())
          );
        const miniEval = computeMiniAuctionEvaluation({
          roomCode: code,
          roomName: record.name,
          status: record.status || 'completed',
          participants: Array.from(record.participants.values()),
          miniState: restoredMiniState,
          settings: record.settings,
          allCompletedBids: record.all_completed_bids,
          unsoldPool: record.unsold_pool,
          startedAt: record.auction_state.auction_started_at ?? null,
          completedAt: baseResults.completed_at,
        });
        baseResults.auction_format = 'IPL_2027_MINI';
        baseResults.mini_evaluation = miniEval;
        baseResults.total_players_auctioned = miniEval.totalPlayersSold;
        baseResults.total_money_spent = miniEval.totalAuctionExpenditureInr;
        record.results = baseResults;
      }
    }
    record.auction_state.total_eligible_passers = this.getEligibleBidders(record).length;

    const now = Date.now();
    let recoveredLifecycleState = false;

    if (this.isRoomTerminated(record)) {
      record.status = 'terminated';
      record.auction_state.phase = 'terminated';
      record.auction_state.status = 'terminated';
      record.auction_state.is_paused = false;
      record.auction_state.timer_ends_at = 0;
      record.auction_state.stage_ends_at = undefined;
      for (const p of record.participants.values()) {
        if (!p.is_spectator && p.role !== 'spectator') {
          p.participation_status = 'DISQUALIFIED';
          p.disqualification_reason = p.disqualification_reason || record.termination_reason || ALL_MANAGERS_EXITED_REASON;
          p.disqualified_at = p.disqualified_at || record.terminated_at || now;
        }
      }
      this.rooms.set(code, record);
      console.log(`[RESTORE] Terminated room ${code} restored cleanly from database (no timers started).`);
      return record;
    }

    // Safe recovery for inconsistent or expired trading_window snapshots
    if (record.stage === 'trading_window' || record.auction_state.phase === 'trading') {
      if (!record.auction_state.round1_completed && record.pool.length > 0) {
        // Incomplete Round 1 saved prematurely as trading_window -> restore to Round 1
        record.stage = 'main_auction';
        record.auction_state.stage = 'main_auction';
        record.auction_state.phase = 'bidding';
        record.auction_state.round_number = 1;
        record.auction_state.round1_completed = false;
        record.auction_state.round2_completed = false;
        record.auction_state.trading_started = false;
        record.auction_state.trading_completed = false;
        record.auction_state.stage_ends_at = undefined;
        record.auction_state.stage_duration_seconds = undefined;
        record.auction_state.pause_remaining_ms = record.settings.timer_seconds * 1000;
        record.auction_state.timer_ends_at = now + record.auction_state.pause_remaining_ms;
        record.auction_state.is_paused = true;
        record.auto_paused_reason = 'server_restart';
        recoveredLifecycleState = true;
        this.addCommentary(record, `Room recovered: resumed paused Round 1 auction with ${record.pool.length} remaining players.`, 'stage');
      } else if (!record.auction_state.round2_completed && (record.unsold_pool.length > 0 || (record.pool.length > 0 && record.auction_state.round_number === 2))) {
        // Incomplete Round 2 saved prematurely as trading_window -> restore to Round 2
        if (record.pool.length === 0 && record.unsold_pool.length > 0) {
          record.pool = [...record.unsold_pool];
          record.unsold_pool = [];
        }
        record.stage = 'unsold_auction';
        record.auction_state.stage = 'unsold_auction';
        record.auction_state.phase = 'unsold_round';
        record.auction_state.round_number = 2;
        record.auction_state.round1_completed = true;
        record.auction_state.round2_completed = false;
        record.auction_state.trading_started = false;
        record.auction_state.trading_completed = false;
        record.auction_state.stage_ends_at = undefined;
        record.auction_state.stage_duration_seconds = undefined;
        record.auction_state.pause_remaining_ms = undefined;
        record.auction_state.is_paused = false;
        record.auto_paused_reason = null;
        recoveredLifecycleState = true;
        this.addCommentary(record, `Room recovered: resumed Round 2 auction before unlocking Trade Round.`, 'stage');
      } else if (
        record.auction_state.trading_completed === true ||
        !record.auction_state.stage_ends_at ||
        now >= record.auction_state.stage_ends_at ||
        !this.isTradingEligible(record)
      ) {
        // Trading deadline expired or trading ineligible/already concluded -> advance safely to Final Evaluation
        for (const offer of record.pending_trades.values()) {
          if (offer.status === 'pending' || offer.status === 'countered') {
            offer.status = 'cancelled';
          }
        }
        record.stage = 'squad_evaluation';
        record.auction_state.stage = 'squad_evaluation';
        record.auction_state.phase = 'evaluation';
        record.auction_state.round1_completed = true;
        record.auction_state.round2_completed = true;
        record.auction_state.trading_started = true;
        record.auction_state.trading_completed = true;
        record.auction_state.stage_ends_at = undefined;
        record.auction_state.stage_duration_seconds = undefined;
        this.refreshParticipantMetrics(record);
        record.results = computeAuctionResults(
          record.room_code,
          Array.from(record.participants.values()),
          record.settings,
          record.all_completed_bids,
          record.completed_trades,
          Array.from(record.playing_xi_submissions.values())
        );
        if (isMini && restoredMiniState) {
          record.results.auction_format = 'IPL_2027_MINI';
          record.results.mini_evaluation = computeMiniAuctionEvaluation({
            roomCode: code,
            roomName: record.name,
            status: record.status || 'evaluation',
            participants: Array.from(record.participants.values()),
            miniState: restoredMiniState,
            settings: record.settings,
            allCompletedBids: record.all_completed_bids,
            unsoldPool: record.unsold_pool,
            startedAt: record.auction_state.auction_started_at ?? null,
            completedAt: record.results.completed_at,
          });
        }
        recoveredLifecycleState = true;
        this.addCommentary(record, `Room recovered: trading session concluded cleanly into Final Evaluation.`, 'stage');
      } else {
        // Valid active Trade Round with remaining time -> preserve exact stage_ends_at countdown
        record.stage = 'trading_window';
        record.auction_state.stage = 'trading_window';
        record.auction_state.phase = 'trading';
        record.auction_state.trading_started = true;
        record.auction_state.trading_completed = false;
        this.scheduleStageDeadlineTimer(record, record.auction_state.stage_ends_at - now);
      }
    }

    this.rooms.set(code, record);

    // Timer & lifecycle rehydration
    if (record.auction_state.phase === 'announcing' && record.auction_state.current_player) {
      const announceEndsAt = record.auction_state.announcement_ends_at || 0;
      const remainingAnnounceMs =
        announceEndsAt > now ? Math.min(8000, Math.max(1200, announceEndsAt - now)) : 3500;
      record.auction_state.announcement_ends_at = now + remainingAnnounceMs;
      if (!record.auction_state.is_paused) {
        record.auction_state.is_paused = true;
        record.auction_state.pause_remaining_ms = remainingAnnounceMs;
        record.auto_paused_reason = 'server_restart';
        recoveredLifecycleState = true;
      } else if (!record.auction_state.pause_remaining_ms || record.auction_state.pause_remaining_ms <= 500) {
        record.auction_state.pause_remaining_ms = remainingAnnounceMs;
        record.auto_paused_reason = 'server_restart';
        recoveredLifecycleState = true;
      }
    } else if (record.auction_state.phase === 'bidding' && record.auction_state.current_player) {
      const endsAt = record.auction_state.timer_ends_at || 0;
      const wasPausedWithoutRemaining =
        record.auction_state.is_paused === true &&
        (record.auction_state.pause_remaining_ms === undefined || record.auction_state.pause_remaining_ms <= 0);

      if (now >= endsAt && !wasPausedWithoutRemaining && !record.auction_state.is_paused) {
        // Timer expired during downtime while actively running -> resolve via authoritative sale/unsold logic without emitting live socket gavel events
        const outcome = this.resolveExpiredBiddingPlayer(record, { isRecovery: true, now });
        record.auction_state.is_paused = true;
        record.auto_paused_reason = 'server_restart';
        recoveredLifecycleState = true;
        if (outcome === 'sold' || outcome === 'unsold') {
          this.addCommentary(
            record,
            `Room recovered after restart. Previous player auction deterministically resolved (${record.auction_state.current_player.name}: ${outcome.toUpperCase()}).`,
            'stage'
          );
        }
      } else {
        // Time remains OR room was stranded paused with no saved pause_remaining_ms -> recover cleanly & auto-resume on host reconnect
        const remainingMs =
          now < endsAt && endsAt - now > 1000
            ? Math.min(record.settings.timer_seconds * 1000, endsAt - now)
            : record.settings.timer_seconds * 1000;

        if (!record.auction_state.is_paused || wasPausedWithoutRemaining) {
          record.auction_state.pause_remaining_ms = remainingMs;
          record.auction_state.timer_ends_at = now + remainingMs;
          record.auction_state.is_paused = true;
          record.auto_paused_reason = 'server_restart';
          recoveredLifecycleState = true;
        }
        this.addCommentary(record, `Room recovered after restart. Bidding ready to resume at ${formatCurrency(record.auction_state.current_bid)}.`, 'bid');
      }
    }

    if (
      record.elite_challenge &&
      (record.elite_challenge.status === 'OPEN' || record.elite_challenge.status === 'TIE_BREAKER')
    ) {
      if (now >= record.elite_challenge.deadline_at) {
        this.settleEliteChallenge(record.room_code);
        recoveredLifecycleState = true;
      } else {
        // Restore exact server deadline without resetting timer!
        this.startEliteChallengeTimerLoop(record);
      }
    }

    if (
      (record.auction_state.phase === 'unsold' || record.auction_state.phase === 'sold') &&
      !record.auction_state.is_paused &&
      !record.next_player_handle
    ) {
      this.scheduleNextPlayer(record, 2500);
    }

    if (recoveredLifecycleState) {
      await this.saveRoomSnapshot(code, 'recovered_lifecycle_state').catch(() => { });
    }

    console.log(`[RESTORE] Room ${code} successfully restored from database (Phase: ${record.auction_state.phase}, Stage: ${record.stage}).`);
    return record;
  }

  public async restoreAllActiveRoomsFromDb(): Promise<number> {
    let count = 0;
    try {
      const activeCodes = await loadAllActiveRoomCodes();
      for (const code of activeCodes) {
        this.restoringRooms.add(code);
        try {
          const snapshot = await loadLatestRoomSnapshot(code);
          if (snapshot) {
            await this.restoreRoomFromSnapshot(snapshot);
            count++;
          }
        } catch (err: any) {
          console.error(`[RESTORE ERROR] Room ${code} restore failed:`, err.message);
        } finally {
          this.restoringRooms.delete(code);
        }
      }
    } catch (err: any) {
      console.error('[RESTORE ERROR] Could not load active room codes:', err.message);
    }
    return count;
  }

  public async snapshotAllActiveRooms(): Promise<void> {
    for (const room of this.rooms.values()) {
      await this.saveRoomSnapshot(room.room_code, 'graceful_shutdown');
    }
  }
}
