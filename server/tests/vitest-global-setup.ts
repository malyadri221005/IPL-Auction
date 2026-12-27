import fs from 'fs';
import path from 'path';
import cp from 'child_process';
import { PrismaClient } from '@prisma/client';
import { ensureMysqlRunning, isPortListening, stopMysql } from '../../scripts/db-manager';
import { resolveSafeTestDatabaseUrl } from './test-db-url';

let startedMysqlForTests = false;

export async function setup() {
  const { url, adminUrl, database } = resolveSafeTestDatabaseUrl();

  (process.env as Record<string, string | undefined>).NODE_ENV = 'test';
  process.env.DATABASE_URL = url;

  const alreadyListening = await isPortListening(3306);
  const mysqlReady = alreadyListening ? true : await ensureMysqlRunning(false);
  if (!alreadyListening && mysqlReady) {
    startedMysqlForTests = true;
  }

  if (!mysqlReady) {
    console.warn('[VITEST GLOBAL SETUP] Local MySQL server is unavailable on port 3306; DB-dependent tests will fail.');
    return;
  }

  const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  try {
    await adminPrisma.$executeRawUnsafe(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await adminPrisma.$disconnect();
  }

  const migrationsDir = path.resolve(process.cwd(), 'prisma', 'migrations');
  const expectedMigrations = fs.existsSync(migrationsDir)
    ? fs
        .readdirSync(migrationsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];

  let needsDeploy = expectedMigrations.length > 0;
  const testPrisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const appliedRows = await testPrisma.$queryRawUnsafe<Array<{ migration_name: string }>>(
      'SELECT migration_name FROM `_prisma_migrations` WHERE finished_at IS NOT NULL'
    );
    const appliedSet = new Set(appliedRows.map((r) => r.migration_name));
    needsDeploy = expectedMigrations.some((m) => !appliedSet.has(m));
  } catch {
    needsDeploy = true;
  } finally {
    await testPrisma.$disconnect();
  }

  if (needsDeploy) {
    cp.execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
  }
}

export async function teardown() {
  if (startedMysqlForTests) {
    await stopMysql();
    startedMysqlForTests = false;
  }
}
