import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'fs';
import path from 'path';
import { ALL_PLAYERS, RAW_PLAYER_DATABASE } from '../../src/shared/player-data';
import { getMini2027PlayerById } from '../../src/shared/ipl-2027-mini-backend';
import { ALL_PKL_PLAYERS } from '../../src/shared/pkl-player-data';
import {
  IPL_2026_MEGA_IMAGE_INVENTORY,
  PKL_NEUTRAL_SILHOUETTE_PATH,
  AUCTION_STRIKERS_JERSEY_TEMPLATE_PATH,
  AUCTION_STRIKERS_LOGO_PATH,
  get2026MegaImageEntry,
} from '../../src/shared/image-inventory';
import { getPlayerPhotograph } from '../../src/shared/auction-results-engine';
import { PlayerPortrait } from '../../src/components/PlayerPortrait';

function readWebpDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
  const chunkType = buf.subarray(12, 16).toString('ascii');
  if (chunkType === 'VP8X') {
    const w = 1 + buf.readUIntLE(24, 3);
    const h = 1 + buf.readUIntLE(27, 3);
    return { width: w, height: h };
  }
  if (chunkType === 'VP8 ') {
    const w = buf.readUInt16LE(26) & 0x3fff;
    const h = buf.readUInt16LE(28) & 0x3fff;
    return { width: w, height: h };
  }
  if (chunkType === 'VP8L') {
    const b = buf.readUInt32LE(21);
    const w = (b & 0x3fff) + 1;
    const h = ((b >> 14) & 0x3fff) + 1;
    return { width: w, height: h };
  }
  throw new Error(`Unknown WebP chunk type: ${chunkType} in ${filePath}`);
}

describe('Auction Strikers — IPL 2026 Mega Auction Player Image System (274 Players)', () => {
  const rootDir = process.cwd();
  const megaDir = path.resolve(rootDir, 'public', 'images', 'players', '2026-mega');
  const inventoryPath = path.resolve(rootDir, 'src', 'shared', 'image-inventory', '2026-mega.json');
  const contactSheetPath = path.resolve(rootDir, 'public', 'contact-sheet-2026-mega.html');

  it('1. Inventory JSON exists with exactly 274 unique IPL 2026 Mega Auction records matching players-database.json', () => {
    expect(fs.existsSync(inventoryPath)).toBe(true);
    expect(RAW_PLAYER_DATABASE.length).toBe(274);
    expect(Object.keys(IPL_2026_MEGA_IMAGE_INVENTORY).length).toBe(274);

    const seenIds = new Set<string>();
    const seenFiles = new Set<string>();

    for (const raw of RAW_PLAYER_DATABASE) {
      expect(seenIds.has(raw.id)).toBe(false);
      seenIds.add(raw.id);

      const entry = IPL_2026_MEGA_IMAGE_INVENTORY[raw.id];
      expect(entry).toBeDefined();
      expect(entry.playerId).toBe(raw.id);
      expect(entry.playerName).toBe(raw.player_name);
      expect(entry.dataset).toBe('IPL_2026_MEGA');
      expect(['REAL', 'GENERATED_JERSEY', 'PENDING_REVIEW', 'MISSING']).toContain(entry.imageType);
      expect(entry.jerseyNumber).toBe(raw.jersey_number ?? null);

      if (entry.imageFilename) {
        expect(seenFiles.has(entry.imageFilename)).toBe(false);
        seenFiles.add(entry.imageFilename);
      }
    }
    expect(seenIds.size).toBe(274);
    expect(seenFiles.size).toBe(274);
  });

  it('2. Every player has an approved REAL or GENERATED_JERSEY image (no unverified/IPL legacy approvals)', () => {
    let realCount = 0;
    let jerseyCount = 0;
    let missingNumberCount = 0;

    for (const entry of Object.values(IPL_2026_MEGA_IMAGE_INVENTORY)) {
      expect(['REAL', 'GENERATED_JERSEY']).toContain(entry.imageType);
      expect(entry.originalSource.toLowerCase()).not.toContain('iplt20.com');
      expect(entry.originalSource.toLowerCase()).not.toContain('official ipl t20 media assets');

      if (entry.jerseyNumber === null) {
        missingNumberCount++;
        expect(entry.fallbackReason).toContain('NUMBER_MISSING');
      }

      if (entry.imageType === 'REAL') {
        realCount++;
        expect(entry.sourceUrl).toMatch(/^https:\/\//);
        expect(entry.sourceUrl!.toLowerCase()).not.toContain('iplt20.com');
        expect(entry.imageAuthor.length).toBeGreaterThan(0);
        expect(entry.licenseType.length).toBeGreaterThan(0);
        expect(entry.rightsStatus).toBe('VERIFIED_OPEN_LICENSE');
        expect(entry.verificationStatus).toBe('APPROVED_REAL');
      } else {
        jerseyCount++;
        expect(entry.rightsStatus).toBe('OWNED_FIRST_PARTY');
        expect(entry.licenseType).toBe('FIRST_PARTY_GENERATED');
        expect(['APPROVED_GENERATED_JERSEY', 'APPROVED_GENERATED_NO_NUMBER']).toContain(entry.verificationStatus);
      }
    }

    expect(realCount).toBeGreaterThan(0);
    expect(realCount + jerseyCount).toBe(274);
    expect(missingNumberCount).toBe(23);
  });

  it('3. All 274 WebP portrait files exist on disk at exact 1200x1500 (4:5) resolution', () => {
    expect(fs.existsSync(megaDir)).toBe(true);
    for (let i = 1; i <= 274; i++) {
      const pid = `p-${String(i).padStart(3, '0')}`;
      const filePath = path.join(megaDir, `${pid}.webp`);
      expect(fs.existsSync(filePath), `Missing image file: ${filePath}`).toBe(true);
      const stat = fs.statSync(filePath);
      expect(stat.size).toBeGreaterThan(5000);
      const dims = readWebpDimensions(filePath);
      expect(dims.width, `Bad width for ${pid}`).toBe(1200);
      expect(dims.height, `Bad height for ${pid}`).toBe(1500);
    }
  });

  it('4. Master Auction Strikers jersey template, logo, PKL neutral silhouette, and compliant hero asset exist', () => {
    const assets = [
      AUCTION_STRIKERS_JERSEY_TEMPLATE_PATH,
      AUCTION_STRIKERS_LOGO_PATH,
      PKL_NEUTRAL_SILHOUETTE_PATH,
      '/images/hero-auction-strikers-cricket.webp',
    ];
    for (const rel of assets) {
      const full = path.join(rootDir, 'public', rel.replace(/^\//, ''));
      expect(fs.existsSync(full), `Missing asset: ${full}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(5000);
    }
  });

  it('5. PlayerPortrait renders compliant WebP images for IPL 2026 and preserves dataset isolation for PKL & 2027 Mini', () => {
    // IPL 2026 Mega player (REAL or GENERATED_JERSEY)
    const megaSample = ALL_PLAYERS[0];
    const megaHtml = renderToStaticMarkup(React.createElement(PlayerPortrait, { player: megaSample }));
    expect(megaHtml).toContain('<img');
    expect(megaHtml).toContain(`/images/players/2026-mega/${megaSample.id}.webp`);
    expect(megaHtml).not.toContain('VERIFIED');
    expect(megaHtml).not.toContain('OFFICIAL PHOTO');

    // Compact variant for IPL 2026
    const compactHtml = renderToStaticMarkup(
      React.createElement(PlayerPortrait, { player: megaSample, variant: 'compact', size: 'sm' })
    );
    expect(compactHtml).toContain(`/images/players/2026-mega/${megaSample.id}.webp`);

    // PKL player MUST NOT receive Auction Strikers cricket jersey or 2026-mega image
    const pklSample = ALL_PKL_PLAYERS[0];
    const pklHtml = renderToStaticMarkup(React.createElement(PlayerPortrait, { player: pklSample }));
    expect(pklHtml).not.toContain('/images/players/2026-mega/');
    expect(pklHtml).not.toContain('Auction Strikers jersey');
    expect(pklHtml).toContain(pklSample.name);

    // IPL 2027 Mini player stays isolated (not mapped to 2026-mega)
    const miniSample = getMini2027PlayerById('mini2027-001')!;
    const miniHtml = renderToStaticMarkup(React.createElement(PlayerPortrait, { player: miniSample }));
    expect(miniHtml).not.toContain('/images/players/2026-mega/');
    expect(miniHtml).toContain(miniSample.name);

    // Helper rejects non-2026 IDs cleanly
    expect(get2026MegaImageEntry('k-001')).toBeUndefined();
    expect(get2026MegaImageEntry('mini2027-001')).toBeUndefined();
    expect(getPlayerPhotograph('k-001', 'PKL')).toBe(PKL_NEUTRAL_SILHOUETTE_PATH);
    expect(getPlayerPhotograph('p-001', 'IPL')).toBe('/images/players/2026-mega/p-001.webp');
  });

  it('6. ALL_PLAYERS hydration accurately exposes image_type, has_photo, and compliant paths', () => {
    expect(ALL_PLAYERS.length).toBe(274);
    for (const player of ALL_PLAYERS) {
      const meta = IPL_2026_MEGA_IMAGE_INVENTORY[player.id];
      expect(meta).toBeDefined();
      expect(player.image_url).toBe(`/images/players/2026-mega/${player.id}.webp`);
      expect(player.image_type).toBe(meta.imageType);
      if (meta.imageType === 'REAL') {
        expect(player.has_photo).toBe(true);
      } else {
        expect(player.has_photo).toBe(false);
        expect(player.photo_source).toContain('AI-generated representation');
      }
    }
  });

  it('7. Legacy IPL domain and hero cutouts are retired from active config/hero', () => {
    const nextConfig = fs.readFileSync(path.resolve(rootDir, 'next.config.mjs'), 'utf-8');
    expect(nextConfig).not.toContain('www.iplt20.com');

    const hero = fs.readFileSync(path.resolve(rootDir, 'src/components/HeroSection.tsx'), 'utf-8');
    expect(hero).not.toContain('hero-rohit-cutout.webp');
    expect(hero).not.toContain('hero-rahul-cutout.webp');
    expect(hero).not.toContain('hero-auction-strikers-cricket.webp');
    expect(hero).toContain('IPL 2027 MEGA AUCTION');
    expect(hero).toContain('PKL AUCTION');
  });

  it('8. Full 274-player manual review contact sheet exists with sections A–E', () => {
    expect(fs.existsSync(contactSheetPath)).toBe(true);
    const html = fs.readFileSync(contactSheetPath, 'utf-8');
    expect(html).toContain('A. Approved Real Photographs');
    expect(html).toContain('B. Generated Auction Strikers Jersey Portraits');
    expect(html).toContain('C. Pending Verification');
    expect(html).toContain('D. Missing Jersey Numbers');
    expect(html).toContain('E. Missing or Failed Images');
    expect(html).toContain('/images/players/2026-mega/p-001.webp');
    expect(html).toContain('/images/players/2026-mega/p-274.webp');
  });
});
