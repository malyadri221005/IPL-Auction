import fs from 'fs';
import os from 'os';
import path from 'path';
import cp from 'child_process';

export const OFFICIAL_ORIGIN = 'https://www.iplt20.com';
export const OUTPUT_DIR = path.join(process.cwd(), 'data', '04_IPL_2027_MEGA_AUCTION');
export const EXPORTS_DIR = path.join(OUTPUT_DIR, 'exports');
export const REPORTS_DIR = path.join(OUTPUT_DIR, 'reports');
export const SNAPSHOT_DIR = path.join(OUTPUT_DIR, 'sources', 'snapshots');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function assertOfficialAllowedUrl(url: string): void {
  if (!url.startsWith(`${OFFICIAL_ORIGIN}/`)) {
    throw new Error(`Refusing non-official URL: ${url}`);
  }
  const u = new URL(url);
  for (const disallowed of ['/api/', '/admin/', '/e2e/', '/webview/']) {
    if (u.pathname.startsWith(disallowed)) {
      throw new Error(`Refusing robots.txt disallowed path: ${url}`);
    }
  }
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchHtmlWithRetry(url: string, retries = 3, delayMs = 1500): Promise<string> {
  assertOfficialAllowedUrl(url);
  let lastErr: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(25000),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} fetching ${url}`);
      }
      return await resp.text();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleep(delayMs * attempt);
      }
    }
  }
  throw new Error(`Failed to fetch ${url} after ${retries} attempts: ${String(lastErr)}`);
}

/**
 * Decodes Next.js App Router RSC chunks (`self.__next_f.push([1,"..."])`)
 * from an official HTML page snapshot.
 */
export function extractNextFChunks(html: string): string[] {
  const chunks: string[] = [];
  const regex = /self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/gs;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    try {
      chunks.push(JSON.parse(match[1]));
    } catch {
      // Ignore malformed non-string chunks
    }
  }
  return chunks;
}

/**
 * Extracts a balanced JSON object starting at `startIndex` in a string.
 */
export function extractJsonObjectAt(text: string, startIndex: number): unknown {
  let depth = 0;
  let inString = false;
  let escape = false;
  let started = false;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      depth++;
      started = true;
    } else if (ch === '}') {
      depth--;
      if (started && depth === 0) {
        return JSON.parse(text.slice(startIndex, i + 1));
      }
    }
  }
  throw new Error('Could not find balanced JSON object in RSC chunk.');
}

export interface PlaywrightJob {
  key: string;
  url: string;
  mode: 'auction_team' | 'auction_sold' | 'auction_unsold' | 'team_squad' | 'player_profile';
}

export interface PlaywrightJobResult<T = any> {
  key: string;
  url: string;
  mode: string;
  ok: boolean;
  data?: T;
  error?: string;
}

export function runPlaywrightJobs(
  jobs: PlaywrightJob[],
  options: { delayMs?: number } = {}
): PlaywrightJobResult[] {
  if (jobs.length === 0) return [];
  for (const job of jobs) {
    assertOfficialAllowedUrl(job.url);
  }
  const helperPath = path.join(__dirname, 'playwright-helper.py');
  if (!fs.existsSync(helperPath)) {
    throw new Error(`Playwright helper script not found: ${helperPath}`);
  }
  const tmpFile = path.join(os.tmpdir(), `ipl2027_pw_${Date.now()}_${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify({ jobs, delayMs: options.delayMs ?? 1200 }), 'utf-8');
  try {
    const pythonCmd = process.env.PYTHON_BIN || 'python';
    const proc = cp.spawnSync(pythonCmd, [helperPath, tmpFile], {
      encoding: 'utf-8',
      maxBuffer: 25 * 1024 * 1024,
      timeout: Math.max(60000, jobs.length * 45000),
    });
    if (proc.status !== 0) {
      throw new Error(`Playwright helper failed (exit ${proc.status}): ${proc.stderr || proc.stdout}`);
    }
    const parsed = JSON.parse(proc.stdout);
    if (!Array.isArray(parsed.results)) {
      throw new Error('Playwright helper returned unexpected payload shape.');
    }
    return parsed.results as PlaywrightJobResult[];
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function readSnapshotIfExists<T>(filename: string, maxAgeHours = 24): T | null {
  const fullPath = path.join(SNAPSHOT_DIR, filename);
  if (!fs.existsSync(fullPath)) return null;
  const stats = fs.statSync(fullPath);
  const ageHours = (Date.now() - stats.mtimeMs) / (1000 * 60 * 60);
  if (ageHours > maxAgeHours) return null;
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

export function writeSnapshot(filename: string, payload: unknown): string {
  ensureDir(SNAPSHOT_DIR);
  const fullPath = path.join(SNAPSHOT_DIR, filename);
  fs.writeFileSync(fullPath, JSON.stringify(payload, null, 2), 'utf-8');
  return fullPath;
}

export function writeTextSnapshot(filename: string, content: string): string {
  ensureDir(SNAPSHOT_DIR);
  const fullPath = path.join(SNAPSHOT_DIR, filename);
  fs.writeFileSync(fullPath, content, 'utf-8');
  return fullPath;
}
