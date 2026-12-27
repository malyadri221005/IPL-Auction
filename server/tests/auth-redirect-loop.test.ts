import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '../../src/middleware';
import { GET as authMeGet } from '../../src/app/api/auth/me/route';
import { db, prisma } from '../../src/lib/db';
import {
  AUTH_COOKIE_NAME,
  createSession,
  hashPassword,
  shouldUseSecureCookies,
} from '../../src/lib/auth';
import {
  sanitizeRedirectTarget,
  tryConsumeAuthAutoRedirect,
  clearAuthRedirectGuard,
  getAuthSession,
  resetAuthSessionCache,
  StorageLike,
} from '../../src/lib/auth-client';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

describe('Login Redirect Loop & Auth Session Sync Regression Suite', () => {
  const testEmail = 'redirect_loop_test@iplauction.test';
  let testUserId = '';
  let validToken = '';

  beforeAll(async () => {
    try {
      await prisma.user.deleteMany({ where: { email: testEmail } });
    } catch {}

    const password_hash = await hashPassword('LoopTestPass123!');
    const user = await db.user.create({
      data: {
        name: 'Loop Test User',
        email: testEmail,
        password_hash,
      },
    });
    testUserId = user.id;

    const session = await createSession(user.id);
    validToken = session.sessionToken;
  });

  afterAll(async () => {
    try {
      await prisma.user.deleteMany({ where: { email: testEmail } });
    } catch {}
  });

  describe('1. Middleware Protection & Query Preservation', () => {
    it('redirects unauthenticated /create?format=ipl-2027-mini to /login preserving query params', () => {
      const req = new NextRequest('http://localhost:3000/create?format=ipl-2027-mini');
      const res = middleware(req);

      expect(res.status).toBe(307);
      const location = res.headers.get('location');
      expect(location).toBe(
        'http://localhost:3000/login?redirect=%2Fcreate%3Fformat%3Dipl-2027-mini'
      );
    });

    it('allows authenticated requests with session cookie to /create?format=ipl-2027-mini', () => {
      const req = new NextRequest('http://localhost:3000/create?format=ipl-2027-mini', {
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=${validToken}`,
        },
      });
      const res = middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    });

    it('never redirects /login?redirect=%2Fcreate away in middleware', () => {
      const req = new NextRequest('http://localhost:3000/login?redirect=%2Fcreate', {
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=stale_or_invalid_token`,
        },
      });
      const res = middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    });
  });

  describe('2. /api/auth/me Validation & Cookie Re-Sync', () => {
    it('returns { authenticated: false, user: null } with no-store headers when unauthenticated', async () => {
      const req = new NextRequest('http://localhost:3000/api/auth/me');
      const res = await authMeGet(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({ authenticated: false, user: null });
      expect(res.headers.get('cache-control')).toContain('no-store');
      expect(res.headers.get('set-cookie')).toBeNull();
    });

    it('clears invalid/expired cookie and returns unauthenticated', async () => {
      const req = new NextRequest('http://localhost:3000/api/auth/me', {
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=invalid_expired_token_12345`,
        },
      });
      const res = await authMeGet(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toEqual({ authenticated: false, user: null });
      const setCookie = res.headers.get('set-cookie') || '';
      expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=`);
      expect(setCookie).toContain('Max-Age=0');
    });

    it('authenticates valid session cookie without rewriting cookie', async () => {
      const req = new NextRequest('http://localhost:3000/api/auth/me', {
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=${validToken}`,
        },
      });
      const res = await authMeGet(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.authenticated).toBe(true);
      expect(body.user.id).toBe(testUserId);
      expect(res.headers.get('set-cookie')).toBeNull();
    });

    it('re-syncs HTTP-only cookie when authenticated via Bearer token without cookie (prevents middleware loop)', async () => {
      const req = new NextRequest('http://localhost:3000/api/auth/me', {
        headers: {
          authorization: `Bearer ${validToken}`,
        },
      });
      const res = await authMeGet(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.authenticated).toBe(true);
      expect(body.user.id).toBe(testUserId);

      const setCookie = res.headers.get('set-cookie') || '';
      expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=${validToken}`);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('Path=/');
    });

    it('heals stale cookie when a valid Bearer token differs from stale cookie', async () => {
      const req = new NextRequest('http://localhost:3000/api/auth/me', {
        headers: {
          cookie: `${AUTH_COOKIE_NAME}=stale_token_old`,
          authorization: `Bearer ${validToken}`,
        },
      });
      const res = await authMeGet(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.authenticated).toBe(true);
      expect(body.user.id).toBe(testUserId);
      const setCookie = res.headers.get('set-cookie') || '';
      expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=${validToken}`);
    });
  });

  describe('3. Cookie Security Helper (HTTP localhost vs HTTPS production)', () => {
    it('does not force Secure cookies on local http:// requests even in production mode', () => {
      vi.stubEnv('NODE_ENV', 'production');
      try {
        const httpReq = new NextRequest('http://localhost:3000/api/auth/login');
        expect(shouldUseSecureCookies(httpReq)).toBe(false);

        const httpsReq = new NextRequest('https://app.example.com/api/auth/login', {
          headers: { 'x-forwarded-proto': 'https' },
        });
        expect(shouldUseSecureCookies(httpsReq)).toBe(true);
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe('4. Frontend Redirect Sanitization, Loop Guard & Request Deduplication', () => {
    it('sanitizes redirect targets to block self-loops and open redirects while preserving valid query params', () => {
      expect(sanitizeRedirectTarget('/create?format=ipl-2027-mini')).toBe('/create?format=ipl-2027-mini');
      expect(sanitizeRedirectTarget('/room/ABC123')).toBe('/room/ABC123');
      expect(sanitizeRedirectTarget('/login')).toBe('/');
      expect(sanitizeRedirectTarget('/login?redirect=%2Fcreate')).toBe('/');
      expect(sanitizeRedirectTarget('/register?redirect=%2Fcreate')).toBe('/');
      expect(sanitizeRedirectTarget('https://evil.example.com/phish')).toBe('/');
      expect(sanitizeRedirectTarget('//evil.example.com')).toBe('/');
      expect(sanitizeRedirectTarget('')).toBe('/');
      expect(sanitizeRedirectTarget(null)).toBe('/');
    });

    it('breaks repeated auto-redirect loops within the guard window and resets when cleared', () => {
      const storage = createMemoryStorage();
      const target = '/create?format=ipl-2027-mini';
      const t0 = 1_700_000_000_000;

      // First redirect attempt is permitted
      expect(tryConsumeAuthAutoRedirect(target, t0, storage)).toBe(true);
      // Immediate bounce back to /login within 10s must be blocked
      expect(tryConsumeAuthAutoRedirect(target, t0 + 1500, storage)).toBe(false);

      // Clearing guard (after successful page load or manual login) permits again
      clearAuthRedirectGuard(storage);
      expect(tryConsumeAuthAutoRedirect(target, t0 + 2000, storage)).toBe(true);

      // After 10s window expires, permits again
      expect(tryConsumeAuthAutoRedirect(target, t0 + 15_000, storage)).toBe(true);
    });

    it('deduplicates concurrent getAuthSession() calls into a single /api/auth/me fetch', async () => {
      resetAuthSessionCache();
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ authenticated: false, user: null }),
      });
      const origFetch = global.fetch;
      global.fetch = fetchMock as any;

      try {
        const [r1, r2, r3] = await Promise.all([
          getAuthSession(),
          getAuthSession(),
          getAuthSession(),
        ]);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(r1.data.authenticated).toBe(false);
        expect(r2.data.authenticated).toBe(false);
        expect(r3.data.authenticated).toBe(false);
      } finally {
        global.fetch = origFetch;
        resetAuthSessionCache();
      }
    });
  });
});
