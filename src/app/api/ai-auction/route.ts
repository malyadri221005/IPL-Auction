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
  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (cookieToken) return cookieToken;
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) return authHeader.slice(7);
  return '';
}

/** Lists saved/active AI Auction sessions for the logged-in user. */
export async function GET(req: NextRequest) {
  const token = extractToken(req);
  if (!token) {
    return NextResponse.json({ error: 'Authentication required to list saved results.' }, { status: 401 });
  }
  const session = await validateSessionToken(token);
  if (!session?.user) {
    return NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 });
  }

  try {
    const res = await fetch(`${getBackendUrl()}/api/ai-auction`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({ sessions: [] }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ sessions: [], error: 'Auction server unreachable.' }, { status: 503 });
  }
}

/** Creates a new AI Auction session — supports BOTH guests and authenticated users. */
export async function POST(req: NextRequest) {
  const token = extractToken(req);
  const body = await req.json().catch(() => ({}));

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${getBackendUrl()}/api/ai-auction`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { error: 'Unable to reach the real-time auction server on port 3001.' },
      { status: 503 }
    );
  }
}
