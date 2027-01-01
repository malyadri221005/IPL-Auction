import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function getBackendUrl(): string {
  if (process.env.BACKEND_INTERNAL_URL) return process.env.BACKEND_INTERNAL_URL.replace(/\/$/, '');
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return process.env.NODE_ENV === 'production'
    ? 'https://ipl-auction-backend-495n.onrender.com'
    : 'http://localhost:3001';
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const authHeader = req.headers.get('authorization');
  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const guestToken = req.headers.get('x-ai-guest-token') || req.nextUrl.searchParams.get('guest_token') || '';

  const headers: Record<string, string> = {};
  if (authHeader) headers.Authorization = authHeader;
  else if (cookieToken) headers.Authorization = `Bearer ${cookieToken}`;
  if (guestToken) headers['x-ai-guest-token'] = guestToken;

  try {
    const res = await fetch(`${getBackendUrl()}/api/ai-auction/${encodeURIComponent(id)}`, {
      headers,
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Auction server unreachable.' }, { status: 503 });
  }
}
