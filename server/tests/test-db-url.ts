import dotenv from 'dotenv';

const DEFAULT_TEST_DB_URL = 'mysql://root:@localhost:3306/ipl_auction_test';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/**
 * Resolves the MySQL connection URL used exclusively by Vitest suites.
 * Never targets the primary dev database (`ipl_auction`) or a non-local host
 * unless `ALLOW_TEST_REMOTE_DB=true` is explicitly set with a non-dev database.
 */
export function resolveSafeTestDatabaseUrl(): {
  url: string;
  adminUrl: string;
  database: string;
  host: string;
} {
  dotenv.config();

  const raw = (process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || DEFAULT_TEST_DB_URL).trim();
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid test DATABASE_URL: ${raw}`);
  }

  const host = parsed.hostname.toLowerCase();
  if (!LOCAL_HOSTS.has(host) && process.env.ALLOW_TEST_REMOTE_DB !== 'true') {
    throw new Error(
      `Refusing to run automated tests against non-local database host "${parsed.hostname}". Configure a local test database via TEST_DATABASE_URL.`
    );
  }

  const currentDb = parsed.pathname.replace(/^\/+/, '').split('/')[0];
  if (!currentDb || currentDb === 'ipl_auction') {
    parsed.pathname = '/ipl_auction_test';
  }

  const database = parsed.pathname.replace(/^\/+/, '').split('/')[0];
  const adminParsed = new URL(parsed.toString());
  adminParsed.pathname = '/mysql';

  return {
    url: parsed.toString(),
    adminUrl: adminParsed.toString(),
    database,
    host,
  };
}
