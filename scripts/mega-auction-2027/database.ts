import fs from 'fs';
import path from 'path';
import cp from 'child_process';
import { PrismaClient, Prisma } from './generated-client';

export const REQUIRED_DATABASE_NAME = 'mega_auction_2027';

export interface ParsedDatabaseTarget {
  url: string;
  host: string;
  port: string;
  user: string;
  database: string;
}

/**
 * Strictly requires MEGA_AUCTION_2027_DATABASE_URL and refuses ANY database
 * other than `mega_auction_2027`. Never falls back to DATABASE_URL.
 */
export function getValidatedDatabaseUrl(): ParsedDatabaseTarget {
  const raw = process.env.MEGA_AUCTION_2027_DATABASE_URL;
  if (!raw || raw.trim() === '') {
    throw new Error(
      'MEGA_AUCTION_2027_DATABASE_URL is required and must point explicitly to the `mega_auction_2027` MySQL database. ' +
      'Refusing to fall back to DATABASE_URL.'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error('MEGA_AUCTION_2027_DATABASE_URL is not a valid MySQL connection URL.');
  }

  if (parsed.protocol !== 'mysql:') {
    throw new Error(
      `MEGA_AUCTION_2027_DATABASE_URL must use mysql:// protocol (got "${parsed.protocol}").`
    );
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (database !== REQUIRED_DATABASE_NAME) {
    throw new Error(
      `SAFETY STOP: MEGA_AUCTION_2027_DATABASE_URL targets database "${database}", ` +
      `not "${REQUIRED_DATABASE_NAME}". Aborting immediately without making any connection or write.`
    );
  }

  return {
    url: raw.trim(),
    host: parsed.hostname,
    port: parsed.port || '3306',
    user: decodeURIComponent(parsed.username || 'root'),
    database,
  };
}

let cachedClient: PrismaClient | null = null;
let cachedClientUrl: string | null = null;

export function getMegaAuctionPrisma(): PrismaClient {
  const target = getValidatedDatabaseUrl();
  if (cachedClient && cachedClientUrl === target.url) {
    return cachedClient;
  }
  cachedClient = new PrismaClient({
    datasources: {
      db: { url: target.url },
    },
    log: ['error'],
  });
  cachedClientUrl = target.url;
  return cachedClient;
}

export async function disconnectMegaAuctionPrisma(): Promise<void> {
  if (cachedClient) {
    await cachedClient.$disconnect();
    cachedClient = null;
    cachedClientUrl = null;
  }
}

/**
 * Runtime safety gate: executes `SELECT DATABASE() AS db_name` on the active
 * connection and throws immediately if it is not literally `mega_auction_2027`.
 */
export async function assertConnectedToMegaAuctionDb(client: PrismaClient): Promise<string> {
  // Also re-validate env var before querying
  getValidatedDatabaseUrl();
  const rows = await client.$queryRaw<Array<{ db_name: string | null }>>`SELECT DATABASE() AS db_name`;
  const activeDb = rows[0]?.db_name ?? null;
  if (activeDb !== REQUIRED_DATABASE_NAME) {
    throw new Error(
      `SAFETY STOP: Active MySQL connection is on database "${activeDb}", expected "${REQUIRED_DATABASE_NAME}". ` +
      'Refusing to execute write operation.'
    );
  }
  return activeDb;
}

export function locateMysqlCli(): string | null {
  const candidates = [
    'C:\\xampp\\mysql\\bin\\mysql.exe',
    'D:\\xampp\\mysql\\bin\\mysql.exe',
    'C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysql.exe',
    'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe',
    '/usr/local/mysql/bin/mysql',
    '/usr/bin/mysql',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

/**
 * Creates `mega_auction_2027` and its tables idempotently using the isolated
 * SQL migration file. Refuses any target other than `mega_auction_2027`.
 */
export function applyCreateDatabaseSql(): void {
  const target = getValidatedDatabaseUrl();
  const parsed = new URL(target.url);
  const password = decodeURIComponent(parsed.password || '');
  const sqlPath = path.join(
    process.cwd(),
    'prisma',
    'mega-auction-2027',
    'sql',
    '001_create_database_and_schema.sql'
  );
  if (!fs.existsSync(sqlPath)) {
    throw new Error(`Migration SQL file not found: ${sqlPath}`);
  }
  const sql = fs.readFileSync(sqlPath, 'utf-8');

  // Guard against any accidental DROP or reference to another database in SQL
  if (/\bDROP\s+(?:DATABASE|SCHEMA|TABLE)\b/i.test(sql)) {
    throw new Error('SAFETY STOP: SQL migration must not contain DROP statements.');
  }

  const mysqlBin = locateMysqlCli();
  if (!mysqlBin) {
    throw new Error(
      'Could not find `mysql` CLI executable. Run prisma/mega-auction-2027/sql/001_create_database_and_schema.sql manually.'
    );
  }

  const args = ['-h', target.host, '-P', target.port, '-u', target.user];
  if (password) {
    args.push(`--password=${password}`);
  }
  const result = cp.spawnSync(mysqlBin, args, {
    input: sql,
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  if (result.status !== 0) {
    throw new Error(`Failed to execute SQL migration for ${REQUIRED_DATABASE_NAME}: ${result.stderr || result.stdout}`);
  }
}

export async function verifyAndCountTables(client: PrismaClient): Promise<Record<string, number>> {
  await assertConnectedToMegaAuctionDb(client);
  const [teams, players, squadMembers, auctionResults, scrapeRuns] = await Promise.all([
    client.megaAuctionTeam.count(),
    client.megaAuctionPlayer.count(),
    client.megaAuctionSquadMember.count(),
    client.megaAuctionResult.count(),
    client.megaAuctionScrapeRun.count(),
  ]);
  return {
    mega_auction_2027_teams: teams,
    mega_auction_2027_players: players,
    mega_auction_2027_squad_members: squadMembers,
    mega_auction_2027_auction_results: auctionResults,
    mega_auction_2027_scrape_runs: scrapeRuns,
  };
}

export function toDecimalOrNull(value: number | null | undefined): Prisma.Decimal | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return new Prisma.Decimal(value.toFixed(2));
}

export { PrismaClient, Prisma };

// CLI helper: `tsx scripts/mega-auction-2027/database.ts init`
if (require.main === module || process.argv[1]?.replace(/\\/g, '/').endsWith('mega-auction-2027/database.ts')) {
  const cmd = process.argv[2] ?? 'check';
  (async () => {
    try {
      const target = getValidatedDatabaseUrl();
      if (cmd === 'init') {
        console.log(`[MEGA-2027 DB] Applying idempotent schema SQL for ${target.database} at ${target.host}:${target.port}...`);
        applyCreateDatabaseSql();
        const client = getMegaAuctionPrisma();
        const counts = await verifyAndCountTables(client);
        console.log('[MEGA-2027 DB] Schema ready. Table row counts:', counts);
        await disconnectMegaAuctionPrisma();
      } else {
        const client = getMegaAuctionPrisma();
        const activeDb = await assertConnectedToMegaAuctionDb(client);
        const counts = await verifyAndCountTables(client);
        console.log(`[MEGA-2027 DB] Connected to verified database: ${activeDb}`);
        console.log('[MEGA-2027 DB] Table row counts:', counts);
        await disconnectMegaAuctionPrisma();
      }
    } catch (err: any) {
      console.error(`[MEGA-2027 DB ERROR] ${err.message}`);
      process.exit(1);
    }
  })();
}
