import { apiFetch, ApiResponse } from '@/lib/api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
  socket_token?: string;
  error?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const REDIRECT_GUARD_KEY = 'ipl_auth_redirect_guard';
const REDIRECT_GUARD_WINDOW_MS = 10_000;

let inFlightAuthPromise: Promise<ApiResponse<AuthMeResponse>> | null = null;

/**
 * Sanitizes redirect targets used by /login and /register so open redirects
 * and self-redirect loops (/login, /register, or nested ?redirect=...) are prevented.
 */
export function sanitizeRedirectTarget(rawRedirect: string | null | undefined): string {
  if (!rawRedirect || typeof rawRedirect !== 'string') {
    return '/';
  }
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  const pathOnly = trimmed.split('?')[0].split('#')[0];
  if (pathOnly === '/login' || pathOnly === '/register') {
    return '/';
  }
  return trimmed;
}

/**
 * Deduplicates simultaneous /api/auth/me requests across mounted components
 * (e.g., UserNav + LoginForm or UserNav + CreateRoomContent).
 */
export function getAuthSession(forceRefresh = false): Promise<ApiResponse<AuthMeResponse>> {
  if (forceRefresh) {
    inFlightAuthPromise = null;
  }
  if (!inFlightAuthPromise) {
    inFlightAuthPromise = apiFetch<AuthMeResponse>('/api/auth/me').finally(() => {
      inFlightAuthPromise = null;
    });
  }
  return inFlightAuthPromise;
}

export function resetAuthSessionCache(): void {
  inFlightAuthPromise = null;
}

export function setClientAuthState(user: AuthUser, socketToken?: string): void {
  resetAuthSessionCache();
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('ipl_display_name', user.name);
    localStorage.setItem('ipl_auth_cache', JSON.stringify(user));
    if (socketToken) {
      localStorage.setItem('ipl_session_token', socketToken);
    }
  } catch {}
  window.dispatchEvent(new CustomEvent('ipl-auth-change', { detail: user }));
}

export function clearClientAuthState(): void {
  resetAuthSessionCache();
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('ipl_auth_cache');
    localStorage.removeItem('ipl_session_token');
    localStorage.removeItem('ipl_display_name');
  } catch {}
  window.dispatchEvent(new CustomEvent('ipl-auth-change', { detail: null }));
}

function getSessionStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Prevents infinite redirect loops between /login (or /register) and middleware-protected
 * routes if the server cookie is unavailable or rejected by the browser.
 */
export function tryConsumeAuthAutoRedirect(
  target: string,
  now = Date.now(),
  storage?: StorageLike
): boolean {
  const store = getSessionStorage(storage);
  if (!store) return true;

  try {
    const raw = store.getItem(REDIRECT_GUARD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { target?: string; count?: number; ts?: number };
      if (
        parsed.target === target &&
        typeof parsed.ts === 'number' &&
        now - parsed.ts < REDIRECT_GUARD_WINDOW_MS &&
        (parsed.count ?? 0) >= 1
      ) {
        return false;
      }
    }
    store.setItem(REDIRECT_GUARD_KEY, JSON.stringify({ target, count: 1, ts: now }));
    return true;
  } catch {
    return true;
  }
}

export function clearAuthRedirectGuard(storage?: StorageLike): void {
  const store = getSessionStorage(storage);
  if (!store) return;
  try {
    store.removeItem(REDIRECT_GUARD_KEY);
  } catch {}
}
