import mega2026InventoryRaw from './2026-mega.json';
import { ImageInventoryEntry } from '../types';

/**
 * Authoritative IPL 2026 Mega Auction (274 players) image inventory.
 * Strictly isolated by dataset — do not mix PKL or IPL 2027 player IDs here.
 */
export const IPL_2026_MEGA_IMAGE_INVENTORY: Record<string, ImageInventoryEntry> =
  mega2026InventoryRaw as unknown as Record<string, ImageInventoryEntry>;

export const PKL_NEUTRAL_SILHOUETTE_PATH = '/images/placeholders/pkl/neutral-silhouette.webp';
export const AUCTION_STRIKERS_JERSEY_TEMPLATE_PATH = '/images/jerseys/auction-strikers/master-template.webp';
export const AUCTION_STRIKERS_LOGO_PATH = '/images/jerseys/auction-strikers/logo.webp';

/**
 * Resolves an authoritative image inventory entry strictly by stable player ID
 * for the IPL 2026 Mega Auction dataset (`p-001` .. `p-274`).
 */
export function get2026MegaImageEntry(playerId: string | null | undefined): ImageInventoryEntry | undefined {
  if (!playerId || !/^p-\d{3}$/.test(playerId)) {
    return undefined;
  }
  return IPL_2026_MEGA_IMAGE_INVENTORY[playerId];
}

/**
 * Returns the public image path for an IPL 2026 Mega Auction player if approved
 * (`REAL` or `GENERATED_JERSEY`), or null when pending/missing.
 */
export function get2026MegaImagePath(playerId: string | null | undefined): string | null {
  const entry = get2026MegaImageEntry(playerId);
  if (!entry || !entry.imageFilename) {
    return null;
  }
  if (entry.imageType === 'REAL' || entry.imageType === 'GENERATED_JERSEY') {
    return entry.imageFilename;
  }
  return null;
}

export function isIpl2026MegaPlayerId(playerId: string | null | undefined): boolean {
  return Boolean(playerId && /^p-\d{3}$/.test(playerId));
}
