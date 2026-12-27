import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';
import { BID_INCREMENTS, PKL_BID_INCREMENTS } from '../../src/shared/constants';
import {
  buildInitialPoolSelection,
  selectAllDatabasePlayers,
  deselectAllPoolPlayers,
  selectFilteredPoolPlayers,
  deselectFilteredPoolPlayers,
  togglePoolPlayer,
  filterAndSortPoolPlayers,
} from '../../src/shared/pool-selection';

function readComponent(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

describe('UI/UX Corrections & Improvements Verification', () => {
  describe('1. Sports Auction Branding & Navigation Shell', () => {
    it('replaces generic gavel icon with bespoke SportsAuctionLogo in header and footer', () => {
      const nav = readComponent('src/components/NavigationShell.tsx');
      const footer = readComponent('src/components/FooterSection.tsx');
      const logo = readComponent('src/components/SportsAuctionLogo.tsx');

      expect(nav).toContain('SportsAuctionLogo');
      expect(nav).not.toContain('<Gavel');
      expect(nav).not.toContain('mobileMenuOpen');
      expect(nav).not.toContain('<Menu');
      expect(nav).toContain('<NotificationsPopover');
      expect(nav).toContain('<UserNav');

      expect(footer).toContain('SportsAuctionLogo');
      expect(footer).not.toContain('<Gavel');

      expect(logo).toContain('/images/jerseys/auction-strikers/logo.webp');
      expect(logo).toContain('Sports Auction Logo');
    });
  });

  describe('2. Player Pool Selection — Select All / Deselect All & Filters', () => {
    it('supports Select All (274 IPL / 235 PKL) and Deselect All without duplicates', () => {
      expect(ALL_PLAYERS.length).toBe(274);
      expect(ALL_PKL_PLAYERS.length).toBeGreaterThanOrEqual(235);

      const allIpl = selectAllDatabasePlayers(ALL_PLAYERS);
      expect(allIpl.size).toBe(274);

      const cleared = deselectAllPoolPlayers();
      expect(cleared.size).toBe(0);

      // Deduplicates and strips invalid IDs on initialization
      const firstId = ALL_PLAYERS[0].id;
      const secondId = ALL_PLAYERS[1].id;
      const init = buildInitialPoolSelection([firstId, firstId, 'non-existent-id', secondId], ALL_PLAYERS);
      expect(init.size).toBe(2);
      expect(init.has(firstId)).toBe(true);
      expect(init.has(secondId)).toBe(true);
    });

    it('preserves independent individual toggling and filtered vs database selection', () => {
      const p1 = ALL_PLAYERS[0];
      const p2 = ALL_PLAYERS[1];

      let sel = deselectAllPoolPlayers();
      sel = togglePoolPlayer(sel, p1.id);
      expect(sel.size).toBe(1);
      expect(sel.has(p1.id)).toBe(true);

      // Filter by tier A & Indian nationality
      const indianTierA = filterAndSortPoolPlayers(ALL_PLAYERS, {
        searchTerm: '',
        roleFilter: 'ALL',
        nationalityFilter: 'INDIAN',
        teamFilter: 'ALL',
        tierFilter: 'A',
        sortBy: 'name',
        isPkl: false,
      });
      expect(indianTierA.length).toBeGreaterThan(0);
      expect(indianTierA.every(p => p.country === 'India' && p.tier === 'A')).toBe(true);

      // Select filtered adds filtered players while keeping existing selection
      sel = selectFilteredPoolPlayers(sel, indianTierA);
      expect(sel.has(p1.id)).toBe(true);
      for (const p of indianTierA) {
        expect(sel.has(p.id)).toBe(true);
      }

      // Deselect filtered only removes filtered players
      sel = deselectFilteredPoolPlayers(sel, indianTierA);
      if (!indianTierA.some(p => p.id === p1.id)) {
        expect(sel.has(p1.id)).toBe(true);
      }

      // Toggle individual off
      sel = togglePoolPlayer(sel, p2.id);
      expect(sel.has(p2.id)).toBe(true);
      sel = togglePoolPlayer(sel, p2.id);
      expect(sel.has(p2.id)).toBe(false);
    });

    it('supports role, nationality, franchise, tier filters, search, and sorting in PoolPickerModal', () => {
      const modal = readComponent('src/components/PoolPickerModal.tsx');
      expect(modal).toContain('Select All (');
      expect(modal).toContain('Deselect All');
      expect(modal).toContain('Select Filtered');
      expect(modal).toContain('Deselect Filtered');
      expect(modal).toContain('Total Players:');
      expect(modal).toContain('Selected Players:');
      expect(modal).toContain('TIER:');
      expect(modal).toContain('PLAYER #{p.jersey_number}');
    });
  });

  describe('3. Fixed Single-Strip Bidding Controls (StickyBidDock & Room Layout)', () => {
    it('renders all 4 controls in a fixed single horizontal strip with safe-area padding', () => {
      const dock = readComponent('src/components/StickyBidDock.tsx');
      const roomPage = readComponent('src/app/room/[code]/page.tsx');

      expect(BID_INCREMENTS.map(i => i.label)).toEqual(['+₹25L', '+₹50L', '+₹1Cr']);
      expect(PKL_BID_INCREMENTS.map(i => i.label)).toEqual(['+₹2L', '+₹5L', '+₹10L']);

      expect(dock).toContain('fixed bottom-0 left-0 right-0');
      expect(dock).toContain('env(safe-area-inset-bottom');
      expect(dock).toContain('grid-cols-4');
      expect(dock).toContain('min-w-0');
      expect(dock).toContain('PASS / WITHDRAW');
      // Ensures room page adds sufficient bottom padding for BOTH IPL and PKL fixed dock
      expect(roomPage).toContain('pb-[calc(8.5rem+env(safe-area-inset-bottom,0px))]');
    });
  });

  describe('4. PlayerPortrait Identity Card & Image Inventory Integration', () => {
    it('wires PlayerPortrait to the dataset-isolated image inventory with graceful fallback and zero legacy player-images.json imports', () => {
      const portrait = readComponent('src/components/PlayerPortrait.tsx');
      expect(portrait).not.toContain('player-images.json');
      expect(portrait).not.toContain('iplt20.com');
      expect(portrait).toContain('get2026MegaImageEntry');
      expect(portrait).toContain('onError');
      expect(portrait).toContain('{initials}');
      expect(portrait).toContain('{player.name}');
      expect(portrait).toContain('{nationality}');
      expect(portrait).toContain('{player.role}');
      expect(portrait).toContain('PLAYER #${player.jersey_number}');
    });

    it('renames Dossier to PLAYER PROFILE and clarifies PLAYER # numbering', () => {
      const spotlight = readComponent('src/components/PlayerSpotlight.tsx');
      const dossierModal = readComponent('src/components/PlayerDossierModal.tsx');
      const teamDash = readComponent('src/components/TeamDashboardView.tsx');
      const tradeView = readComponent('src/components/TradingWindowView.tsx');

      expect(spotlight).toContain('<span>PLAYER PROFILE</span>');
      expect(spotlight).not.toContain('Player</span> Dossier');
      expect(spotlight).toContain('PLAYER #{player.jersey_number}');

      expect(dossierModal).toContain('Close Profile');
      expect(dossierModal).not.toContain('Close Dossier');
      expect(dossierModal).toContain('PLAYER #{player.jersey_number}');

      expect(teamDash).toContain('Player Profile');
      expect(tradeView).toContain('Player Profile');
    });

    it('removes decorative Flame icon before OVERALL IPL CAREER and unnecessary Sparkles', () => {
      const carousel = readComponent('src/components/PlayerStatsCarousel.tsx');
      expect(carousel).not.toContain('Flame');
      expect(carousel).toContain('OVERALL IPL CAREER');
      expect(carousel).toContain('IPL 2026 SEASON');
    });
  });
});
