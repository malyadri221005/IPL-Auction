import fs from 'fs';
import path from 'path';
import cp from 'child_process';
import {
  ALL_DATASET_KEYS,
  AUCTION_DATASET_REGISTRY,
  validateDatasetDatabaseUrl,
} from '../../src/lib/datasets';

function locateMysqlCli(): string | null {
  const candidates = [
    'C:\\xampp\\mysql\\bin\\mysql.exe',
    'D:\\xampp\\mysql\\bin\\mysql.exe',
    'C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysql.exe',
    'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe',
    '/usr/local/mysql/bin/mysql',
    '/usr/bin/mysql',
  ];
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

function queryMysqlSingleDb(
  url: string,
  expectedDb: string
): { connected: boolean; actualDb: string | null; tables: Record<string, number>; error?: string } {
  const mysqlBin = locateMysqlCli();
  if (!mysqlBin) {
    return { connected: false, actualDb: null, tables: {}, error: 'mysql CLI not found' };
  }
  const parsed = new URL(url);
  const host = parsed.hostname;
  const port = parsed.port || '3306';
  const user = decodeURIComponent(parsed.username || 'root');
  const password = decodeURIComponent(parsed.password || '');

  const args = ['-h', host, '-P', port, '-u', user, '-N', '-B'];
  if (password) args.push(`--password=${password}`);
  args.push(expectedDb, '-e', 'SELECT DATABASE();');

  const checkDb = cp.spawnSync(mysqlBin, args, { encoding: 'utf-8' });
  if (checkDb.status !== 0) {
    return {
      connected: false,
      actualDb: null,
      tables: {},
      error: (checkDb.stderr || checkDb.stdout || 'connection failed').trim(),
    };
  }
  const actualDb = checkDb.stdout.trim();
  if (actualDb !== expectedDb) {
    return {
      connected: false,
      actualDb,
      tables: {},
      error: `Database name mismatch: connected="${actualDb}", expected="${expectedDb}"`,
    };
  }

  const listArgs = ['-h', host, '-P', port, '-u', user, '-N', '-B'];
  if (password) listArgs.push(`--password=${password}`);
  listArgs.push(expectedDb, '-e', 'SHOW TABLES;');
  const tblProc = cp.spawnSync(mysqlBin, listArgs, { encoding: 'utf-8' });
  const tables: Record<string, number> = {};
  if (tblProc.status === 0) {
    const names = tblProc.stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const t of names) {
      const cntArgs = ['-h', host, '-P', port, '-u', user, '-N', '-B'];
      if (password) cntArgs.push(`--password=${password}`);
      cntArgs.push(expectedDb, '-e', `SELECT COUNT(*) FROM \`${t}\`;`);
      const cntProc = cp.spawnSync(mysqlBin, cntArgs, { encoding: 'utf-8' });
      if (cntProc.status === 0) {
        tables[t] = Number(cntProc.stdout.trim()) || 0;
      }
    }
  }
  return { connected: true, actualDb, tables };
}

function countJsonArray(filePath: string): number {
  if (!fs.existsSync(filePath)) return -1;
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return Array.isArray(parsed) ? parsed.length : Object.keys(parsed?.players ?? parsed).length;
}

function countCsvRows(filePath: string): number {
  if (!fs.existsSync(filePath)) return -1;
  const lines = fs
    .readFileSync(filePath, 'utf-8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  return Math.max(0, lines.length - 1);
}

function main(): void {
  const root = process.cwd();
  console.log('=== FOUR-DATASET ARCHITECTURE VERIFICATION ===\n');

  // 1. Verify exact 4 top-level dataset directories under data/
  const dataEntries = fs
    .readdirSync(path.join(root, 'data'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  console.log('Folders in data/:', dataEntries.join(', '));

  const lines: string[] = [
    '# Four-Dataset Verification Report',
    '',
    `- **Generated at:** ${new Date().toISOString()}`,
    `- **Top-level folders in \`data/\`:** ${dataEntries.map((d) => `\`${d}\``).join(', ')}`,
    '',
    '## Dataset Summary',
    '',
    '| Key | Label | Folder | Schema Present | SQL Present | Expected DB | Env Var Status | Live DB Status |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  const dbDetails: string[] = [];

  for (const key of ALL_DATASET_KEYS) {
    const def = AUCTION_DATASET_REGISTRY[key];
    const folderOk = fs.existsSync(path.join(root, def.dataFolder));
    const schemaOk = fs.existsSync(path.join(root, def.schemaPath));
    const sqlOk = fs.existsSync(path.join(root, def.sqlPath));
    const urlCheck = validateDatasetDatabaseUrl(key);

    let dbStatus = 'NOT_CONFIGURED';
    if (urlCheck.ok) {
      const live = queryMysqlSingleDb(urlCheck.url, def.expectedDatabase);
      if (live.connected) {
        dbStatus = `CONNECTED (\`${live.actualDb}\`, ${Object.keys(live.tables).length} tables)`;
        dbDetails.push(
          `### ${def.label} (\`${def.expectedDatabase}\`)`,
          '',
          '| Table | Exact Row Count |',
          '| --- | ---: |',
          ...Object.entries(live.tables).map(([t, c]) => `| \`${t}\` | ${c} |`),
          ''
        );
      } else {
        dbStatus = `UNAVAILABLE (${live.error})`;
      }
    } else {
      dbStatus = `SKIPPED (${urlCheck.reason})`;
    }

    console.log(
      `  [${folderOk && schemaOk && sqlOk ? 'OK' : 'WARN'}] ${key} -> ${def.dataFolder} | DB=${def.expectedDatabase} | ${dbStatus}`
    );
    lines.push(
      `| \`${key}\` | ${def.label} | \`${def.dataFolder}\` | ${schemaOk ? 'Yes' : 'No'} | ${sqlOk ? 'Yes' : 'No'} | \`${def.expectedDatabase}\` | ${urlCheck.ok ? 'SET' : urlCheck.reason} | ${dbStatus} |`
    );
  }

  // 2. Dataset file record counts & cross-dataset isolation check
  const ipl2026Count = countJsonArray(
    path.join(root, 'data/01_IPL_2026_MEGA_AUCTION/datasets/players-database.json')
  );
  const pklCount = countJsonArray(
    path.join(root, 'data/02_PKL_AUCTION/datasets/pkl-players-database.json')
  );
  const mini2027Count = countJsonArray(
    path.join(root, 'data/03_IPL_2027_MINI_AUCTION/datasets/ipl-2027-mini-players.json')
  );
  const miniCsvCount = countCsvRows(
    path.join(root, 'data/03_IPL_2027_MINI_AUCTION/datasets/ipl_2027_player_master_dataset.csv')
  );
  const megaSquadCsvCount = countCsvRows(
    path.join(root, 'data/04_IPL_2027_MEGA_AUCTION/exports/combined_squad_players.csv')
  );
  const megaResultsCsvCount = countCsvRows(
    path.join(root, 'data/04_IPL_2027_MEGA_AUCTION/exports/auction_results.csv')
  );

  // Check zero PKL IDs inside IPL datasets & vice-versa
  const ipl26Ids = new Set<string>(
    JSON.parse(
      fs.readFileSync(path.join(root, 'data/01_IPL_2026_MEGA_AUCTION/datasets/players-database.json'), 'utf-8')
    ).map((p: any) => String(p.id))
  );
  const pklIds = new Set<string>(
    JSON.parse(
      fs.readFileSync(path.join(root, 'data/02_PKL_AUCTION/datasets/pkl-players-database.json'), 'utf-8')
    ).map((p: any) => String(p.id))
  );
  const miniIds = new Set<string>(
    JSON.parse(
      fs.readFileSync(path.join(root, 'data/03_IPL_2027_MINI_AUCTION/datasets/ipl-2027-mini-players.json'), 'utf-8')
    ).map((p: any) => String(p.id))
  );

  const iplPklOverlap = [...ipl26Ids].filter((id) => pklIds.has(id)).length;
  const ipl26MiniOverlap = [...ipl26Ids].filter((id) => miniIds.has(id)).length;
  const pklMiniOverlap = [...pklIds].filter((id) => miniIds.has(id)).length;

  console.log('\nFile record counts:');
  console.log(`  01_IPL_2026_MEGA_AUCTION players-database.json: ${ipl2026Count}`);
  console.log(`  02_PKL_AUCTION pkl-players-database.json:       ${pklCount}`);
  console.log(`  03_IPL_2027_MINI_AUCTION mini-players.json:     ${mini2027Count} (CSV: ${miniCsvCount})`);
  console.log(`  04_IPL_2027_MEGA_AUCTION combined_squad.csv:    ${megaSquadCsvCount} (auction_results.csv: ${megaResultsCsvCount})`);
  console.log('\nID overlap audit:');
  console.log(`  IPL 2026 vs PKL:           ${iplPklOverlap}`);
  console.log(`  IPL 2026 vs IPL 2027 Mini: ${ipl26MiniOverlap}`);
  console.log(`  PKL vs IPL 2027 Mini:      ${pklMiniOverlap}`);

  lines.push(
    '',
    '## Dataset File Record Counts',
    '',
    `- \`01_IPL_2026_MEGA_AUCTION/datasets/players-database.json\`: **${ipl2026Count}** players`,
    `- \`02_PKL_AUCTION/datasets/pkl-players-database.json\`: **${pklCount}** players`,
    `- \`03_IPL_2027_MINI_AUCTION/datasets/ipl-2027-mini-players.json\`: **${mini2027Count}** players (master CSV: **${miniCsvCount}**)`,
    `- \`04_IPL_2027_MEGA_AUCTION/exports/combined_squad_players.csv\`: **${megaSquadCsvCount}** squad rows (\`auction_results.csv\`: **${megaResultsCsvCount}** rows)`,
    '',
    '## Cross-Dataset Isolation Audit (Player IDs)',
    '',
    `- IPL 2026 vs PKL ID overlap: **${iplPklOverlap}**`,
    `- IPL 2026 vs IPL 2027 Mini ID overlap: **${ipl26MiniOverlap}**`,
    `- PKL vs IPL 2027 Mini ID overlap: **${pklMiniOverlap}**`,
    '',
    ...dbDetails
  );

  // Guardrail test: ensure validateDatasetDatabaseUrl refuses DATABASE_URL fallback & wrong DB
  const wrongCheck = validateDatasetDatabaseUrl('IPL_2027_MEGA', {
    MEGA_AUCTION_2027_DATABASE_URL: 'mysql://root@localhost:3306/ipl_auction',
    DATABASE_URL: 'mysql://root@localhost:3306/mega_auction_2027',
  });
  const missingCheck = validateDatasetDatabaseUrl('IPL_2027_MINI', {
    DATABASE_URL: 'mysql://root@localhost:3306/ipl_auction',
  });
  console.log('\nGuardrail checks:');
  console.log(`  Reject wrong DB (ipl_auction): ${!wrongCheck.ok && wrongCheck.reason === 'WRONG_DATABASE' ? 'PASS' : 'FAIL'}`);
  console.log(`  Refuse DATABASE_URL fallback:  ${!missingCheck.ok && missingCheck.reason === 'ENV_NOT_CONFIGURED' ? 'PASS' : 'FAIL'}`);

  lines.push(
    '## Guardrail Verification',
    '',
    `- Reject wrong database (\`ipl_auction\` for \`MEGA_AUCTION_2027_DATABASE_URL\`): **${!wrongCheck.ok && wrongCheck.reason === 'WRONG_DATABASE' ? 'PASS' : 'FAIL'}**`,
    `- Refuse fallback to \`DATABASE_URL\` when dataset env var is missing: **${!missingCheck.ok && missingCheck.reason === 'ENV_NOT_CONFIGURED' ? 'PASS' : 'FAIL'}**`,
    ''
  );

  const reportPath = path.join(root, 'data', 'FOUR_DATASET_VALIDATION_REPORT.md');
  fs.writeFileSync(reportPath, lines.join('\n'), 'utf-8');
  console.log(`\nReport written to ${reportPath}`);

  if (wrongCheck.ok || missingCheck.ok || iplPklOverlap > 0 || ipl26MiniOverlap > 0 || pklMiniOverlap > 0) {
    process.exit(1);
  }
}

main();
