import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, validateSessionToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function getBackendUrl(): string {
  if (process.env.BACKEND_INTERNAL_URL) return process.env.BACKEND_INTERNAL_URL.replace(/\/$/, '');
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return process.env.NODE_ENV === 'production'
    ? 'https://ipl-auction-backend-495n.onrender.com'
    : 'http://localhost:3001';
}

function extractToken(req: NextRequest): string {
  const c = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (c) return c;
  const h = req.headers.get('authorization');
  return h?.startsWith('Bearer ') ? h.slice(7) : '';
}

export async function GET(req: NextRequest) {
  const token = extractToken(req);
  if (!token) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const session = await validateSessionToken(token);
  if (!session?.user) return NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 });

  try {
    const res = await fetch(`${getBackendUrl()}/api/random-draft`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    return NextResponse.json(await res.json().catch(() => ({ sessions: [] })), { status: res.status });
  } catch {
    return NextResponse.json({ sessions: [], error: 'Server unreachable.' }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const token = extractToken(req);
  const body = await req.json().catch(() => ({}));
  try {
    const res = await fetch(`${getBackendUrl()}/api/random-draft`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Server unreachable.' }, { status: 503 });
  }
}
