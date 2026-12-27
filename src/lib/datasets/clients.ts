import {
  ALL_DATASET_KEYS,
  AUCTION_DATASET_REGISTRY,
  validateDatasetDatabaseUrl,
  type AuctionDatasetKey,
} from './config';

export interface DatasetHealthReport {
  key: AuctionDatasetKey;
  label: string;
  sport: 'IPL' | 'PKL';
  seasonYear: number;
  auctionFormat: 'MEGA' | 'MINI' | 'SEASON';
  expectedDatabase: string;
  envVarName: string;
  dataFolder: string;
  status: 'CONFIGURED' | 'ENV_NOT_CONFIGURED' | 'INVALID_CONFIG' | 'WRONG_DATABASE';
  message: string;
  host?: string;
  port?: string;
}

/**
 * Returns non-sensitive configuration status for all four isolated datasets.
 * Never logs or returns database credentials.
 */
export function getAllDatasetConfigStatuses(
  env: Record<string, string | undefined> = process.env
): DatasetHealthReport[] {
  return ALL_DATASET_KEYS.map((key) => {
    const def = AUCTION_DATASET_REGISTRY[key];
    const check = validateDatasetDatabaseUrl(key, env);
    if (check.ok) {
      return {
        key,
        label: def.label,
        sport: def.sport,
        seasonYear: def.seasonYear,
        auctionFormat: def.auctionFormat,
        expectedDatabase: def.expectedDatabase,
        envVarName: def.envVarName,
        dataFolder: def.dataFolder,
        status: 'CONFIGURED',
        message: `Configured for verified database "${check.database}".`,
        host: check.host,
        port: check.port,
      };
    }
    return {
      key,
      label: def.label,
      sport: def.sport,
      seasonYear: def.seasonYear,
      auctionFormat: def.auctionFormat,
      expectedDatabase: def.expectedDatabase,
      envVarName: def.envVarName,
      dataFolder: def.dataFolder,
      status:
        check.reason === 'ENV_NOT_CONFIGURED'
          ? 'ENV_NOT_CONFIGURED'
          : check.reason === 'WRONG_DATABASE'
            ? 'WRONG_DATABASE'
            : 'INVALID_CONFIG',
      message: check.message,
    };
  });
}

/**
 * Helper to validate a dataset URL or throw immediately (never falls back to DATABASE_URL).
 */
export function requireDatasetDatabaseUrl(
  key: AuctionDatasetKey,
  env: Record<string, string | undefined> = process.env
): string {
  const res = validateDatasetDatabaseUrl(key, env);
  if (!res.ok) {
    throw new Error(res.message);
  }
  return res.url;
}
