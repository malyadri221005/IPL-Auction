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

/** Saves an AI Auction session/result to the logged-in user's account in MySQL. */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let token = req.cookies.get(AUTH_COOKIE_NAME)?.value || '';
  if (!token) {
    const authHeader = req.headers.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.slice(7);
  }
  if (!token) {
    return NextResponse.json({ error: 'Please log in to save your AI Auction results.' }, { status: 401 });
  }
  const session = await validateSessionToken(token);
  if (!session?.user) {
    return NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const guestToken = req.headers.get('x-ai-guest-token') || body.access_token || '';

  try {
    const res = await fetch(`${getBackendUrl()}/api/ai-auction/${encodeURIComponent(id)}/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(guestToken ? { 'x-ai-guest-token': guestToken } : {}),
      },
      body: JSON.stringify({ access_token: guestToken }),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Auction server unreachable.' }, { status: 503 });
  }
}
