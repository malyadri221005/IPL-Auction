import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RoomManager } from '../room';
import {
  ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS,
  ELITE_CHALLENGE_THRESHOLD,
  isEliteBidChallengeEligible,
  sanitizeEliteChallengeForViewer,
  shouldTriggerEliteBidChallenge,
} from '../../src/shared/elite-bid-challenge';
import { DEFAULT_PKL_ROOM_SETTINGS, DEFAULT_ROOM_SETTINGS } from '../../src/shared/constants';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { SportsAuctionLogo } from '../../src/components/SportsAuctionLogo';
import fs from 'fs';
import path from 'path';

function createMockIo() {
  const emitted: Array<{ target: string; event: string; payload: any }> = [];
  const io = {
    to: (target: string) => ({
      emit: (event: string, payload?: any) => {
        emitted.push({ target, event, payload });
      },
    }),
    emit: (event: string, payload?: any) => {
      emitted.push({ target: '*', event, payload });
    },
  } as any;
  return { io, emitted };
}

function setupMegaRoom(manager: RoomManager, code = 'ELITE1', count = 3) {
  const room = manager.createRoom(code, 'Elite Test Mega', 'u1', 'Host CSK', 'IPL', 'IPL_MEGA');
  const teams = [
    { id: 'csk', name: 'Chennai Super Kings', short_code: 'CSK', color: '#F9CD05' },
    { id: 'mi', name: 'Mumbai Indians', short_code: 'MI', color: '#004BA0' },
    { id: 'rcb', name: 'Royal Challengers Bengaluru', short_code: 'RCB', color: '#E31B23' },
    { id: 'pbks', name: 'Punjab Kings', short_code: 'PBKS', color: '#DD1F2D' },
  ];

  for (let i = 0; i < count; i++) {
    const uid = `u${i + 1}`;
    manager.joinRoom(code, uid, `Manager ${i + 1}`, `sock-${uid}`);
    manager.pickFranchise(code, uid, teams[i]);
  }

  // Put room into active bidding on a marquee player
  const player = { ...ALL_PLAYERS[0], id: 'p-elite-01', name: 'Test Star', base_price: 2_00_00_000, country: 'India' };
  room.pool = [player, ALL_PLAYERS[1]];
  room.auction_state.phase = 'bidding';
  room.auction_state.current_player = player;
  room.auction_state.current_bid = 17_50_00_000;
  room.auction_state.current_bidder_id = 'u1';
  room.auction_state.timer_ends_at = Date.now() + 20_000;
  room.settings.purse = 100_00_00_000;
  for (const p of room.participants.values()) {
    p.purse_remaining = 100_00_00_000;
    p.squad = [];
  }
  return { room, player };
}

describe('Elite Bid Challenge — IPL Mega Auction Only', () => {
  let manager: RoomManager;
  let mock: ReturnType<typeof createMockIo>;

  beforeEach(() => {
    vi.useFakeTimers();
    mock = createMockIo();
    manager = new RoomManager(mock.io);
  });

  afterEach(() => {
    manager.stopPeriodicSnapshotLoop();
    vi.useRealTimers();
  });

  describe('1. Trigger & Strict Mode Isolation', () => {
    it('is eligible ONLY for IPL Mega Auction (excludes Mini & PKL)', () => {
      expect(isEliteBidChallengeEligible({ ...DEFAULT_ROOM_SETTINGS, auction_format: 'IPL_MEGA', sport_type: 'IPL' })).toBe(true);
      expect(isEliteBidChallengeEligible({ ...DEFAULT_ROOM_SETTINGS, auction_format: 'IPL_2027_MINI', sport_type: 'IPL' })).toBe(false);
      expect(isEliteBidChallengeEligible({ ...DEFAULT_PKL_ROOM_SETTINGS, auction_format: 'PKL', sport_type: 'PKL' })).toBe(false);
    });

    it('does NOT trigger at ₹17.50 Cr or ₹18.00 Cr (strictly > ₹18 Cr)', () => {
      const { room } = setupMegaRoom(manager, 'TRG001');
      // u2 bids ₹18.00 Cr (+50L from ₹17.50 Cr)
      const ok = manager.placeBid('TRG001', 'u2', 50_00_000, false);
      expect(ok).toBe(true);
      expect(room.auction_state.current_bid).toBe(18_00_00_000);
      expect(room.auction_state.phase).toBe('bidding');
      expect(room.elite_challenge).toBeNull();
    });

    it('triggers immediately at ₹18.25 Cr and pauses normal bidding', () => {
      const { room } = setupMegaRoom(manager, 'TRG002');
      room.auction_state.current_bid = 18_00_00_000;
      room.auction_state.current_bidder_id = 'u1';

      const ok = manager.placeBid('TRG002', 'u2', 25_00_000, false);
      expect(ok).toBe(true);
      expect(room.auction_state.current_bid).toBe(18_25_00_000);
      expect(room.auction_state.phase).toBe('elite_challenge');
      expect(room.elite_challenge).not.toBeNull();
      expect(room.elite_challenge!.trigger_live_bid).toBe(18_25_00_000);

      // Normal bidding MUST be rejected while challenge is open
      const blocked = manager.placeBid('TRG002', 'u3', 25_00_000, false);
      expect(blocked).toBe(false);
      // Normal pass MUST also be blocked while challenge is open
      expect(manager.passPlayer('TRG002', 'u3')).toBe(false);
    });

    it('triggers when ₹19 Cr is the first qualifying bid', () => {
      const { room } = setupMegaRoom(manager, 'TRG003');
      room.auction_state.current_bid = 18_00_00_000;
      room.auction_state.current_bidder_id = 'u1';
      const ok = manager.placeBid('TRG003', 'u2', 1_00_00_000, false);
      expect(ok).toBe(true);
      expect(room.auction_state.current_bid).toBe(19_00_00_000);
      expect(room.auction_state.phase).toBe('elite_challenge');
    });

    it('does NOT trigger twice for the same player', () => {
      expect(
        shouldTriggerEliteBidChallenge({
          settings: { ...DEFAULT_ROOM_SETTINGS, auction_format: 'IPL_MEGA', sport_type: 'IPL' },
          liveBidAmount: 20_00_00_000,
          playerId: 'p-1',
          triggeredPlayerIds: new Set(['p-1']),
          hasActiveChallenge: false,
        })
      ).toBe(false);
    });

    it('does NOT trigger in Mini Auction or PKL Auction even above ₹18 Cr', () => {
      expect(
        shouldTriggerEliteBidChallenge({
          settings: { ...DEFAULT_ROOM_SETTINGS, auction_format: 'IPL_2027_MINI', sport_type: 'IPL' },
          liveBidAmount: 22_00_00_000,
          playerId: 'mini-1',
          triggeredPlayerIds: new Set(),
          hasActiveChallenge: false,
        })
      ).toBe(false);
      expect(
        shouldTriggerEliteBidChallenge({
          settings: { ...DEFAULT_PKL_ROOM_SETTINGS, auction_format: 'PKL', sport_type: 'PKL' },
          liveBidAmount: 22_00_00_000,
          playerId: 'pkl-1',
          triggeredPlayerIds: new Set(),
          hasActiveChallenge: false,
        })
      ).toBe(false);
    });
  });

  describe('2. Sealed Submissions, Validation & Privacy', () => {
    it('accepts valid offer, rejects <= live bid, rejects > purse, rejects invalid step, allows edit before deadline, rejects after deadline', () => {
      const { room, player } = setupMegaRoom(manager, 'SUB001', 3);
      manager.openEliteBidChallenge(room, player, 18_25_00_000, 'u1', 30_000);

      // Equal to current live bid rejected
      expect(manager.submitEliteOffer('SUB001', 'u2', 18_25_00_000).success).toBe(false);
      // Below current live bid rejected
      expect(manager.submitEliteOffer('SUB001', 'u2', 17_00_00_000).success).toBe(false);
      // Malformed/non-step rejected
      expect(manager.submitEliteOffer('SUB001', 'u2', 19_10_00_000).success).toBe(false);
      // Above purse rejected
      expect(manager.submitEliteOffer('SUB001', 'u2', 110_00_00_000).success).toBe(false);
      // Above max affordable considering reserve rule (14 empty slots * ₹20L = ₹2.80Cr -> max ₹97.00Cr)
      expect(manager.submitEliteOffer('SUB001', 'u2', 99_00_00_000).success).toBe(false);
      // Valid offer accepted
      expect(manager.submitEliteOffer('SUB001', 'u2', 20_00_00_000).success).toBe(true);
      // Edit allowed before deadline
      expect(manager.submitEliteOffer('SUB001', 'u2', 22_00_00_000).success).toBe(true);
      expect(room.elite_challenge!.submissions['u2'].amount).toBe(22_00_00_000);

      // PASS accepted and prevents re-entry / duplicate PASS
      expect(manager.submitElitePass('SUB001', 'u3').success).toBe(true);
      expect(manager.submitElitePass('SUB001', 'u3').success).toBe(false);
      expect(manager.submitEliteOffer('SUB001', 'u3', 25_00_00_000).success).toBe(false);

      // Privacy check: u1 MUST NOT see u2's amount or u3's PASS while round is open!
      const viewForU1 = sanitizeEliteChallengeForViewer(room.elite_challenge!, 'u1');
      expect(viewForU1.results).toBeNull();
      expect(viewForU1.my_submission).toBeNull();
      expect(viewForU1.responded_count).toBe(2);
      expect(JSON.stringify(viewForU1)).not.toContain('220000000');

      // Advance past deadline -> edits rejected
      vi.advanceTimersByTime(31_000);
      expect(manager.submitEliteOffer('SUB001', 'u2', 25_00_00_000).success).toBe(false);
    });
  });

  describe('3. Winner Selection, Tie-Breaker & All PASS', () => {
    it('awards player to highest valid offer and deducts ONLY winner purse', () => {
      const { room, player } = setupMegaRoom(manager, 'WIN001', 4);
      manager.openEliteBidChallenge(room, player, 18_25_00_000, 'u1', 30_000);

      expect(manager.submitEliteOffer('WIN001', 'u1', 20_00_00_000).success).toBe(true);
      expect(manager.submitEliteOffer('WIN001', 'u2', 23_00_00_000).success).toBe(true);
      expect(manager.submitEliteOffer('WIN001', 'u3', 21_00_00_000).success).toBe(true);
      expect(manager.submitElitePass('WIN001', 'u4').success).toBe(true);

      const outcome = manager.settleEliteChallenge('WIN001');
      expect(outcome).toBe('winner');
      // Duplicate settlement prevented
      expect(manager.settleEliteChallenge('WIN001')).toBe('noop');

      // Only u2 (PBKS/MI) pays ₹23 Cr; all others retain full ₹100 Cr!
      expect(room.participants.get('u2')!.purse_remaining).toBe(77_00_00_000);
      expect(room.participants.get('u2')!.squad.length).toBe(1);
      expect(room.participants.get('u2')!.squad[0].bought_for).toBe(23_00_00_000);

      expect(room.participants.get('u1')!.purse_remaining).toBe(100_00_00_000);
      expect(room.participants.get('u3')!.purse_remaining).toBe(100_00_00_000);
      expect(room.participants.get('u4')!.purse_remaining).toBe(100_00_00_000);
      expect(room.auction_state.phase).toBe('sold');
      expect(room.auction_state.current_bid).toBe(23_00_00_000);

      // Results are revealed only AFTER closure
      const revealed = sanitizeEliteChallengeForViewer(room.elite_challenge!, 'u1');
      expect(revealed.results).not.toBeNull();
      expect(revealed.winner_participant_id).toBe('u2');
      expect(revealed.winning_amount).toBe(23_00_00_000);
    });

    it('launches sudden-death tie-breaker for equal highest offers and excludes non-tied franchises', () => {
      const { room, player } = setupMegaRoom(manager, 'TIE001', 3);
      manager.openEliteBidChallenge(room, player, 18_25_00_000, 'u1', 30_000);

      manager.submitEliteOffer('TIE001', 'u1', 22_00_00_000);
      manager.submitEliteOffer('TIE001', 'u2', 22_00_00_000);
      manager.submitEliteOffer('TIE001', 'u3', 20_00_00_000);

      const res = manager.settleEliteChallenge('TIE001', { tieBreakerDurationMs: 15_000 });
      expect(res).toBe('tie_breaker');
      expect(room.elite_challenge!.status).toBe('TIE_BREAKER');
      expect(room.elite_challenge!.tie_breaker_round).toBe(1);
      expect(room.elite_challenge!.floor_bid).toBe(22_00_00_000);
      expect(room.elite_challenge!.eligible_participant_ids.sort()).toEqual(['u1', 'u2']);

      // Excluded franchise u3 cannot submit in tie-breaker
      expect(manager.submitEliteOffer('TIE001', 'u3', 25_00_00_000).success).toBe(false);
      // Offer equal to tied ₹22 Cr rejected
      expect(manager.submitEliteOffer('TIE001', 'u1', 22_00_00_000).success).toBe(false);
      // u1 raises to ₹24 Cr, u2 passes -> u1 wins ₹24 Cr!
      expect(manager.submitEliteOffer('TIE001', 'u1', 24_00_00_000).success).toBe(true);
      expect(manager.submitElitePass('TIE001', 'u2').success).toBe(true);

      expect(manager.settleEliteChallenge('TIE001')).toBe('winner');
      expect(room.participants.get('u1')!.purse_remaining).toBe(76_00_00_000);
      expect(room.participants.get('u2')!.purse_remaining).toBe(100_00_00_000);
    });

    it('prevents infinite tie-breaker loops and safely resumes live bidding after max rounds', () => {
      const { room, player } = setupMegaRoom(manager, 'LOOP01', 2);
      manager.openEliteBidChallenge(room, player, 18_25_00_000, 'u1', 30_000);

      for (let r = 0; r < ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS; r++) {
        const nextOffer = 20_00_00_000 + r * 1_00_00_000;
        manager.submitEliteOffer('LOOP01', 'u1', nextOffer);
        manager.submitEliteOffer('LOOP01', 'u2', nextOffer);
        expect(manager.settleEliteChallenge('LOOP01', { tieBreakerDurationMs: 15_000 })).toBe('tie_breaker');
      }

      const finalOffer = 20_00_00_000 + ELITE_CHALLENGE_MAX_TIE_BREAKER_ROUNDS * 1_00_00_000;
      manager.submitEliteOffer('LOOP01', 'u1', finalOffer);
      manager.submitEliteOffer('LOOP01', 'u2', finalOffer);
      expect(manager.settleEliteChallenge('LOOP01')).toBe('resumed');
      expect(room.auction_state.phase).toBe('bidding');
      expect(room.auction_state.current_bid).toBe(18_25_00_000);
      expect(room.auction_state.current_bidder_id).toBe('u1');
    });

    it('resumes normal live bidding without UNSOLD or deduction when all franchises PASS', () => {
      const { room, player } = setupMegaRoom(manager, 'PASS01', 3);
      manager.openEliteBidChallenge(room, player, 18_25_00_000, 'u1', 30_000);

      manager.submitElitePass('PASS01', 'u1');
      manager.submitElitePass('PASS01', 'u2');
      manager.submitElitePass('PASS01', 'u3');

      expect(manager.settleEliteChallenge('PASS01')).toBe('resumed');
      expect(room.auction_state.phase).toBe('bidding');
      expect(room.auction_state.current_bid).toBe(18_25_00_000);
      expect(room.auction_state.current_bidder_id).toBe('u1');
      expect(room.auction_state.unsold_count).toBe(0);
      expect(room.participants.get('u1')!.purse_remaining).toBe(100_00_00_000);
      expect(room.participants.get('u2')!.purse_remaining).toBe(100_00_00_000);
      // Should NOT trigger a second time if bidding later goes to ₹19 Cr on same player!
      expect(manager.placeBid('PASS01', 'u2', 75_00_000, false)).toBe(true);
      expect(room.auction_state.phase).toBe('bidding');
    });

    it('restores active challenge countdown without resetting after reconnect sync', () => {
      const { room, player } = setupMegaRoom(manager, 'SYNC01', 2);
      manager.openEliteBidChallenge(room, player, 18_25_00_000, 'u1', 30_000);
      const originalDeadline = room.elite_challenge!.deadline_at;

      vi.advanceTimersByTime(10_000);
      const synced = manager.sendEliteChallengeSyncToParticipant('SYNC01', 'u2');
      expect(synced).not.toBeNull();
      expect(synced!.deadline_at).toBe(originalDeadline);
      expect(synced!.deadline_at - synced!.server_time).toBe(20_000);
    });
  });

  describe('4. Home Page Trophies Removed & Prepared Brand Logo Retained', () => {
    it('removes trophy images from HeroSection & SportsSelectionSection and renders logo.webp', () => {
      const root = process.cwd();
      const hero = fs.readFileSync(path.join(root, 'src/components/HeroSection.tsx'), 'utf-8');
      const sports = fs.readFileSync(path.join(root, 'src/components/SportsSelectionSection.tsx'), 'utf-8');
      expect(hero).not.toContain('trophy-ipl.png');
      expect(hero).not.toContain('trophy-pkl.png');
      expect(sports).not.toContain('trophy-ipl.png');
      expect(sports).not.toContain('trophy-pkl.png');

      const logoHtml = renderToStaticMarkup(React.createElement(SportsAuctionLogo));
      expect(logoHtml).toContain('/images/jerseys/auction-strikers/logo.webp');
    });
  });
});
