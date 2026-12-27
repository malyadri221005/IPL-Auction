import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  AUCTION_FORMAT_METADATA,
  OFFICIAL_IPL_FRANCHISES,
  DEFAULT_ROOM_SETTINGS,
  DEFAULT_PKL_ROOM_SETTINGS,
  resolveAuctionFormat,
} from '../../src/shared/constants';
import { RoomManager } from '../room';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

const mockIo: any = {
  to: () => ({ emit: () => {} }),
  emit: () => {},
};

describe('Phase 2 — Three-Format UI/UX Redesign & Strict Separation', () => {
  it('1. Defines IPL_MEGA, IPL_2027_MINI, and PKL formats while preserving defaults', () => {
    expect(resolveAuctionFormat('IPL', undefined)).toBe('IPL_MEGA');
    expect(resolveAuctionFormat('IPL', 'IPL_MEGA')).toBe('IPL_MEGA');
    expect(resolveAuctionFormat('IPL', 'IPL_2027_MINI')).toBe('IPL_2027_MINI');
    expect(resolveAuctionFormat('PKL', undefined)).toBe('PKL');
    expect(resolveAuctionFormat('PKL', 'IPL_2027_MINI')).toBe('PKL');

    expect(AUCTION_FORMAT_METADATA.IPL_MEGA.defaultRoomName).toBe('IPL Mega Auction');
    expect(AUCTION_FORMAT_METADATA.IPL_2027_MINI.defaultRoomName).toBe('IPL 2027 Mini Auction');
    expect(AUCTION_FORMAT_METADATA.PKL.defaultRoomName).toBe('PKL Pro Auction');

    expect(DEFAULT_ROOM_SETTINGS.sport_type).toBe('IPL');
    expect(DEFAULT_PKL_ROOM_SETTINGS.sport_type).toBe('PKL');
    expect(OFFICIAL_IPL_FRANCHISES.map(f => f.short_code)).toEqual([
      'CSK', 'MI', 'RCB', 'SRH', 'KKR', 'RR', 'DC', 'PBKS', 'GT', 'LSG',
    ]);
  });

  it('2. RoomManager preserves auction_format separation across IPL Mega, IPL 2027 Mini, and PKL', () => {
    const rm = new RoomManager(mockIo);

    const megaRoom = rm.createRoom('MEGA01', 'Mega Test', 'h1', 'Host 1', 'IPL', 'IPL_MEGA');
    expect(megaRoom.settings.sport_type).toBe('IPL');
    expect(megaRoom.settings.auction_format).toBe('IPL_MEGA');

    const miniRoom = rm.createRoom('MINI01', 'Mini 2027 Test', 'h2', 'Host 2', 'IPL', 'IPL_2027_MINI');
    expect(miniRoom.settings.sport_type).toBe('IPL');
    expect(miniRoom.settings.auction_format).toBe('IPL_2027_MINI');

    const pklRoom = rm.createRoom('PKL001', 'PKL Test', 'h3', 'Host 3', 'PKL');
    expect(pklRoom.settings.sport_type).toBe('PKL');
    expect(pklRoom.settings.auction_format).toBe('PKL');

    rm.stopPeriodicSnapshotLoop();
  });

  it('3. Homepage actions use "Start Auction" and keep "Join with Code"', () => {
    const hero = readProjectFile('src/components/HeroSection.tsx');
    const finalCta = readProjectFile('src/components/FinalCtaSection.tsx');
    const modal = readProjectFile('src/components/CreateRoomModal.tsx');
    const arenas = readProjectFile('src/components/SportsSelectionSection.tsx');

    expect(hero).toContain('Start Auction');
    expect(hero).not.toContain('Create a Room');
    expect(hero).toContain('Join with Code');

    expect(finalCta).toContain('Start Auction');
    expect(finalCta).not.toContain('Create a Room');
    expect(finalCta).toContain('Join with Code');

    expect(modal).toContain('IPL MEGA AUCTION');
    expect(modal).toContain('IPL 2027 MINI AUCTION');
    expect(modal).toContain('PKL AUCTION');

    expect(arenas).toContain('IPL MEGA AUCTION');
    expect(arenas).toContain('IPL 2027 MINI AUCTION');
    expect(arenas).toContain('PKL AUCTION');
  });

  it('4. Mini Auction franchise selector & lobby setup include all required UI elements and Phase 3 placeholders', () => {
    const selector = readProjectFile('src/components/IplFranchiseSelector.tsx');
    const setup = readProjectFile('src/components/MiniAuctionLobbySetup.tsx');
    const roomPage = readProjectFile('src/app/room/[code]/page.tsx');

    expect(selector).toContain('OFFICIAL_IPL_FRANCHISES');
    expect(selector).toContain('Selected');
    expect(selector).toContain('Occupied');
    expect(selector).toContain('Available');
    expect(selector).toContain('Custom team names are disabled');

    expect(setup).toContain('Retained Players');
    expect(setup).toContain('Purse Accounting');
    expect(setup).toContain('Auction Slots');
    expect(setup).toContain('Retention salaries shown');

    // Strict separation: Mini lobby renders MiniAuctionLobbySetup; Mega/PKL preserve existing lobby
    expect(roomPage).toContain('auctionState.phase === \'lobby\' && isMiniAuction');
    expect(roomPage).toContain('<MiniAuctionLobbySetup');
    expect(roomPage).toContain('Create Your Team Identity');
  });
});
