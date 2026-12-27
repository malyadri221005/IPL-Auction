import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  IPL_2027_MINI_PLAYERS,
  IPL_2027_MINI_AUCTION_SETS,
  IPL_2027_MINI_FRANCHISES,
  IPL_2027_MINI_CONFIG_TEMPLATE,
  IPL_2027_MINI_PENDING_OFFICIAL_RECORDS,
  getMini2027PlayerById,
  getMini2027PlayerByListNumber,
  getMini2027PlayersBySet,
  getMini2027PlayersBySpecialism,
  getMini2027PlayersByClassification,
  getMini2027FranchiseByCode,
  searchMini2027Players,
  adaptMini2027RecordToPlayer,
  validateIpl2027MiniDataset,
} from '../../src/shared/ipl-2027-mini-data';
import {
  IPL_2027_OFFICIAL_RETENTIONS,
  validateIpl2027RetentionDataset,
} from '../../src/shared/ipl-2027-retention-data';
import { ALL_PLAYERS } from '../../src/shared/player-data';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';

describe('Phase 3 — IPL 2027 Mini Auction Dataset & Franchise Registry', () => {
  it('1. Verifies JSON file exists and contains exactly 282 players', () => {
    const jsonPath = path.resolve(process.cwd(), 'src/shared/ipl-2027-mini-players.json');
    expect(fs.existsSync(jsonPath)).toBe(true);
    const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed.length).toBe(282);
    expect(IPL_2027_MINI_PLAYERS.length).toBe(282);
  });

  it('2. Passes full programmatic validation across all 282 players and 39 sets', () => {
    const report = validateIpl2027MiniDataset();
    expect(report.valid).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.totalPlayers).toBe(282);
    expect(report.totalSets).toBe(39);
    expect(report.hasExact282Players).toBe(true);
    expect(report.hasUniqueListNumbers).toBe(true);
    expect(report.hasContiguousListNumbers1To282).toBe(true);
    expect(report.hasAll39Sets).toBe(true);
    expect(report.hasUniqueIds).toBe(true);
    expect(report.allNamesValid).toBe(true);
    expect(report.allBasePricesValid).toBe(true);
    expect(report.allClassificationsValid).toBe(true);
    expect(report.duplicateFullNames).toEqual([]);
  });

  it('3. Verifies all 39 auction sets in sequential order (1..39)', () => {
    expect(IPL_2027_MINI_AUCTION_SETS.length).toBe(39);
    for (let i = 0; i < 39; i++) {
      expect(IPL_2027_MINI_AUCTION_SETS[i].setNumber).toBe(i + 1);
      expect(IPL_2027_MINI_AUCTION_SETS[i].playerCount).toBeGreaterThan(0);
    }
    expect(IPL_2027_MINI_AUCTION_SETS[0].setCode).toBe('BA1');
    expect(IPL_2027_MINI_AUCTION_SETS[38].setCode).toBe('UAL9');
    expect(getMini2027PlayersBySet('BA1').length).toBe(7);
    expect(getMini2027PlayersBySet(39).length).toBe(8);
  });

  it('4. Verifies unique IDs, contiguous list numbers, and preserved unusual names', () => {
    const ids = new Set(IPL_2027_MINI_PLAYERS.map(p => p.id));
    expect(ids.size).toBe(282);

    const p1 = getMini2027PlayerByListNumber(1);
    expect(p1?.id).toBe('mini2027-001');
    expect(p1?.fullName).toBe('Bevon Jacobs');
    expect(p1?.basePrice).toBe(200);
    expect(p1?.basePriceInr).toBe(20_000_000);

    const p3 = getMini2027PlayerById('mini2027-003');
    expect(p3?.fullName).toBe('Jake Fraser-McGurk');

    const p141 = getMini2027PlayerById('mini2027-141');
    expect(p141?.fullName).toBe("Will O'Rourke");

    const p223 = getMini2027PlayerById('mini2027-223');
    expect(p223?.fullName).toBe('Matthew de Villiers');

    const p276 = getMini2027PlayerById('mini2027-276');
    expect(p276?.fullName).toBe('Irfan ul-Haq');

    const p282 = getMini2027PlayerByListNumber(282);
    expect(p282?.id).toBe('mini2027-282');
    expect(p282?.fullName).toBe('Sumit Sharma');
    expect(p282?.basePrice).toBe(30);
    expect(p282?.basePriceInr).toBe(3_000_000);
  });

  it('5. Verifies base-price distribution, specialisms, countries, and classifications match PDF', () => {
    const report = validateIpl2027MiniDataset();

    expect(report.playersPerSpecialism).toEqual({
      BATTER: 49,
      BOWLER: 106,
      'ALL-ROUNDER': 99,
      WICKETKEEPER: 28,
    });

    expect(report.playersPerClassification).toEqual({
      Uncapped: 204,
      Capped: 76,
      Associate: 2,
    });

    expect(report.basePriceDistributionLakh).toEqual({
      '30': 196,
      '40': 4,
      '50': 6,
      '75': 26,
      '100': 16,
      '125': 2,
      '150': 7,
      '200': 25,
    });

    expect(report.playersPerCountry['India']).toBe(208);
    expect(getMini2027PlayersByClassification('Associate').map(p => p.fullName)).toEqual([
      'Andries Gous',
      'Amshi de Silva',
    ]);
    expect(getMini2027PlayersBySpecialism('WICKETKEEPER').length).toBe(28);
  });

  it('6. Verifies all ten franchise retention rosters, purse values, and slot counts from official data', () => {
    expect(IPL_2027_MINI_FRANCHISES.length).toBe(10);
    expect(IPL_2027_MINI_FRANCHISES.map(f => f.shortCode)).toEqual([
      'CSK', 'MI', 'RCB', 'SRH', 'KKR', 'RR', 'DC', 'PBKS', 'GT', 'LSG',
    ]);
    expect(validateIpl2027RetentionDataset()).toEqual([]);
    expect(IPL_2027_OFFICIAL_RETENTIONS.reduce((sum, f) => sum + f.retainedPlayerCount, 0)).toBe(184);
    expect(IPL_2027_OFFICIAL_RETENTIONS.reduce((sum, f) => sum + f.overseasPlayerCount, 0)).toBe(55);

    for (const franchise of IPL_2027_MINI_FRANCHISES) {
      expect(franchise.season).toBe('2027');
      expect(franchise.logoReference.component).toBe('FranchiseLogo');
      expect(franchise.retainedPlayers.length).toBeGreaterThan(0);
      expect(franchise.retentionDataStatus).toBe('VERIFIED');
      expect(franchise.initialPurse).toBe(130_00_00_000);
      expect(franchise.remainingPurse).toBe(
        IPL_2027_OFFICIAL_RETENTIONS.find(entry => entry.franchiseId === franchise.franchiseId)?.remainingPurseInr
      );
      expect(franchise.purseDataStatus).toBe('VERIFIED');
      expect(franchise.totalSquadSize).toBe(25);
      expect(franchise.occupiedSlots).toBe(franchise.retainedPlayers.length);
      expect(franchise.availableSlots).toBe(25 - franchise.retainedPlayers.length);
      expect(franchise.overseasPlayerCount).toBe(
        franchise.retainedPlayers.filter(player => player.isOverseas).length
      );
    }

    const srh = getMini2027FranchiseByCode('SRH');
    expect(srh?.remainingPurse).toBe(40_15_00_000);
    expect(srh?.retainedPlayers).toHaveLength(18);
    expect(srh?.availableSlots).toBe(7);
    const mi = getMini2027FranchiseByCode('mi');
    expect(mi?.name).toBe('Mumbai Indians');
  });

  it('7. Verifies typed config template marks unverified rules pending and PDF source verified', () => {
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.format).toBe('IPL_2027_MINI');
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.playerEligibility.status).toBe('VERIFIED');
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.playerEligibility.totalAuctionListedPlayers).toBe(282);
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.playerEligibility.totalAuctionSets).toBe(39);

    expect(IPL_2027_MINI_CONFIG_TEMPLATE.maxSquadSize.value).toBe(25);
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.maxSquadSize.status).toBe('VERIFIED');
    expect(IPL_2027_MINI_CONFIG_TEMPLATE.minBidIncrements.status).toBe('PENDING_CONFIRMATION');
    expect(IPL_2027_MINI_PENDING_OFFICIAL_RECORDS.length).toBeGreaterThan(0);
  });

  it('8. Verifies adapter & search helpers work without mutating ALL_PLAYERS (274) or ALL_PKL_PLAYERS (235)', () => {
    expect(ALL_PLAYERS.length).toBe(274);
    expect(ALL_PKL_PLAYERS.length).toBe(235);

    const megaIds = new Set(ALL_PLAYERS.map(p => p.id));
    const pklIds = new Set(ALL_PKL_PLAYERS.map(p => p.id));
    for (const mp of IPL_2027_MINI_PLAYERS) {
      expect(megaIds.has(mp.id)).toBe(false);
      expect(pklIds.has(mp.id)).toBe(false);
    }

    const adapted = adaptMini2027RecordToPlayer(IPL_2027_MINI_PLAYERS[0]);
    expect(adapted.id).toBe('mini2027-001');
    expect(adapted.base_price).toBe(20_000_000);
    expect(searchMini2027Players('Fraser-McGurk').length).toBe(1);
  });
});
