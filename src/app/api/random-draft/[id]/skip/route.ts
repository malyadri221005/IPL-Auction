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

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const auth = req.headers.get('authorization') || (req.cookies.get(AUTH_COOKIE_NAME)?.value ? `Bearer ${req.cookies.get(AUTH_COOKIE_NAME)!.value}` : '');
  const guestToken = req.headers.get('x-draft-guest-token') || body.access_token || '';

  try {
    const res = await fetch(`${getBackendUrl()}/api/random-draft/${encodeURIComponent(id)}/skip`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(auth ? { Authorization: auth } : {}),
        ...(guestToken ? { 'x-draft-guest-token': guestToken } : {}),
      },
      body: JSON.stringify(body),
    });
    return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Server unreachable.' }, { status: 503 });
  }
}
