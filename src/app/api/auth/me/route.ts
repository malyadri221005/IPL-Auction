import { NextRequest, NextResponse } from 'next/server';
import {
  validateSessionToken,
  AUTH_COOKIE_NAME,
  getCookieOptions,
  shouldUseSecureCookies,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET(req: NextRequest) {
  try {
    const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value;
    const authHeader = req.headers.get('authorization');
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';

    if (!cookieToken && !bearerToken) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    let sessionData = cookieToken ? await validateSessionToken(cookieToken) : null;
    let needsCookieSync = false;

    if (!sessionData && bearerToken && bearerToken !== cookieToken) {
      sessionData = await validateSessionToken(bearerToken);
      if (sessionData) {
        needsCookieSync = true;
      }
    }

    const cookieOpts = getCookieOptions(shouldUseSecureCookies(req));

    if (!sessionData) {
      const res = NextResponse.json(
        { authenticated: false, user: null },
        { status: 200, headers: NO_STORE_HEADERS }
      );
      if (cookieToken) {
        // Clear invalid or expired cookie using environment-aware options
        res.cookies.set(AUTH_COOKIE_NAME, '', {
          ...cookieOpts,
          maxAge: 0,
          expires: new Date(0),
        });
      }
      return res;
    }

    const res = NextResponse.json(
      {
        authenticated: true,
        user: sessionData.user,
        socket_token: sessionData.sessionToken,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );

    if (needsCookieSync) {
      // Re-sync missing/stale HTTP-only cookie from valid Bearer session so SSR/middleware stay aligned
      res.cookies.set(AUTH_COOKIE_NAME, sessionData.sessionToken, cookieOpts);
    }

    return res;
  } catch (err: any) {
    console.error('[API Me Error]:', err);
    if (err.name === 'DatabaseConnectionError' || err.statusCode === 503) {
      return NextResponse.json(
        { authenticated: false, error: 'Database service is currently unavailable.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { authenticated: false, error: err.message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
