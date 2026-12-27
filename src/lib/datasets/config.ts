/**
 * Centralized Four-Dataset Configuration Registry.
 *
 * Strictly isolates the four independent auction datasets:
 *  1. IPL_2026_MEGA  -> `ipl_2026_mega_auction`  (IPL_2026_MEGA_DATABASE_URL)
 *  2. PKL_AUCTION    -> `pkl_auction`            (PKL_AUCTION_DATABASE_URL)
 *  3. IPL_2027_MINI  -> `ipl_2027_mini_auction`  (IPL_2027_MINI_DATABASE_URL)
 *  4. IPL_2027_MEGA  -> `mega_auction_2027`      (MEGA_AUCTION_2027_DATABASE_URL)
 *
 * Never falls back to the primary `DATABASE_URL` or exposes raw credentials.
 */

export type AuctionDatasetKey =
  | 'IPL_2026_MEGA'
  | 'PKL_AUCTION'
  | 'IPL_2027_MINI'
  | 'IPL_2027_MEGA';

export interface AuctionDatasetDefinition {
  key: AuctionDatasetKey;
  label: string;
  sport: 'IPL' | 'PKL';
  seasonYear: number;
  auctionFormat: 'MEGA' | 'MINI' | 'SEASON';
  expectedDatabase: string;
  envVarName: string;
  dataFolder: string;
  schemaPath: string;
  sqlPath: string;
  description: string;
}

export const AUCTION_DATASET_REGISTRY: Record<AuctionDatasetKey, AuctionDatasetDefinition> = {
  IPL_2026_MEGA: {
    key: 'IPL_2026_MEGA',
    label: 'IPL 2026 Mega Auction',
    sport: 'IPL',
    seasonYear: 2026,
    auctionFormat: 'MEGA',
    expectedDatabase: 'ipl_2026_mega_auction',
    envVarName: 'IPL_2026_MEGA_DATABASE_URL',
    dataFolder: 'data/01_IPL_2026_MEGA_AUCTION',
    schemaPath: 'data/01_IPL_2026_MEGA_AUCTION/database/schema.prisma',
    sqlPath: 'data/01_IPL_2026_MEGA_AUCTION/database/001_schema.sql',
    description:
      'IPL 2026 Mega Auction player pool (274 players) and Upto2026 season/career stats. Separate from live `ipl_auction`.',
  },
  PKL_AUCTION: {
    key: 'PKL_AUCTION',
    label: 'PKL Auction',
    sport: 'PKL',
    seasonYear: 2026,
    auctionFormat: 'SEASON',
    expectedDatabase: 'pkl_auction',
    envVarName: 'PKL_AUCTION_DATABASE_URL',
    dataFolder: 'data/02_PKL_AUCTION',
    schemaPath: 'data/02_PKL_AUCTION/database/schema.prisma',
    sqlPath: 'data/02_PKL_AUCTION/database/001_schema.sql',
    description:
      'Pro Kabaddi League (PKL) auction player database, 12 franchises, and Kabaddi-specific stats.',
  },
  IPL_2027_MINI: {
    key: 'IPL_2027_MINI',
    label: 'IPL 2027 Mini Auction',
    sport: 'IPL',
    seasonYear: 2027,
    auctionFormat: 'MINI',
    expectedDatabase: 'ipl_2027_mini_auction',
    envVarName: 'IPL_2027_MINI_DATABASE_URL',
    dataFolder: 'data/03_IPL_2027_MINI_AUCTION',
    schemaPath: 'data/03_IPL_2027_MINI_AUCTION/database/schema.prisma',
    sqlPath: 'data/03_IPL_2027_MINI_AUCTION/database/001_schema.sql',
    description:
      'Official 282-player IPL 2027 Mini Auction shortlist (3rd Dec PDF) with V2.2 2026 multi-competition stats. Separate from IPL 2027 Mega Auction.',
  },
  IPL_2027_MEGA: {
    key: 'IPL_2027_MEGA',
    label: 'IPL 2027 Mega Auction',
    sport: 'IPL',
    seasonYear: 2027,
    auctionFormat: 'MEGA',
    expectedDatabase: 'mega_auction_2027',
    envVarName: 'MEGA_AUCTION_2027_DATABASE_URL',
    dataFolder: 'data/04_IPL_2027_MEGA_AUCTION',
    schemaPath: 'prisma/mega-auction-2027/schema.prisma',
    sqlPath: 'prisma/mega-auction-2027/sql/001_create_database_and_schema.sql',
    description:
      'Official IPL 2027 Mega Auction squads (10 teams, 249 players) and auction results (68 sold, 227 unsold) scraped from iplt20.com.',
  },
};

export const ALL_DATASET_KEYS: AuctionDatasetKey[] = [
  'IPL_2026_MEGA',
  'PKL_AUCTION',
  'IPL_2027_MINI',
  'IPL_2027_MEGA',
];

export type DatasetUrlValidationStatus =
  | {
      ok: true;
      url: string;
      database: string;
      host: string;
      port: string;
    }
  | {
      ok: false;
      reason: 'ENV_NOT_CONFIGURED' | 'INVALID_URL' | 'INVALID_PROTOCOL' | 'WRONG_DATABASE';
      message: string;
      actualDatabase?: string;
    };

/**
 * Strictly validates the dedicated environment variable for a dataset.
 * Never falls back to `DATABASE_URL` and never returns credentials in error text.
 */
export function validateDatasetDatabaseUrl(
  key: AuctionDatasetKey,
  env: Record<string, string | undefined> = process.env
): DatasetUrlValidationStatus {
  const def = AUCTION_DATASET_REGISTRY[key];
  const raw = env[def.envVarName];
  if (!raw || raw.trim() === '') {
    return {
      ok: false,
      reason: 'ENV_NOT_CONFIGURED',
      message: `${def.envVarName} is not configured (expected database "${def.expectedDatabase}"). Refusing fallback to DATABASE_URL.`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return {
      ok: false,
      reason: 'INVALID_URL',
      message: `${def.envVarName} is not a valid mysql:// connection URL.`,
    };
  }

  if (parsed.protocol !== 'mysql:') {
    return {
      ok: false,
      reason: 'INVALID_PROTOCOL',
      message: `${def.envVarName} must use mysql:// protocol (got "${parsed.protocol}").`,
    };
  }

  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (actualDatabase !== def.expectedDatabase) {
    return {
      ok: false,
      reason: 'WRONG_DATABASE',
      actualDatabase,
      message: `SAFETY STOP: ${def.envVarName} targets "${actualDatabase}", expected "${def.expectedDatabase}".`,
    };
  }

  return {
    ok: true,
    url: raw.trim(),
    database: actualDatabase,
    host: parsed.hostname,
    port: parsed.port || '3306',
  };
}
