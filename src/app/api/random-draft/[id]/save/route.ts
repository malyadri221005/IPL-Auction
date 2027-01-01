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

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let token = req.cookies.get(AUTH_COOKIE_NAME)?.value || '';
  if (!token) {
    const h = req.headers.get('authorization');
    if (h?.startsWith('Bearer ')) token = h.slice(7);
  }
  if (!token) return NextResponse.json({ error: 'Please log in to save your draft result.' }, { status: 401 });
  const session = await validateSessionToken(token);
  if (!session?.user) return NextResponse.json({ error: 'Invalid or expired session.' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const guestToken = req.headers.get('x-draft-guest-token') || body.access_token || '';

  try {
    const res = await fetch(`${getBackendUrl()}/api/random-draft/${encodeURIComponent(id)}/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(guestToken ? { 'x-draft-guest-token': guestToken } : {}),
      },
      body: JSON.stringify({ access_token: guestToken }),
    });
    return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Server unreachable.' }, { status: 503 });
  }
}
