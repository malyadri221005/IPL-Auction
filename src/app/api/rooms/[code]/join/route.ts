import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, validateSessionToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { MAX_MINI_AUCTION_MANAGERS, MAX_ROOM_PARTICIPANTS } from '@/shared/constants';
import {
  getMiniAuctionLobbyCapacity,
  resolveRoomAuctionFormat,
} from '@/shared/ipl-2027-mini-backend';

export const dynamic = 'force-dynamic';

function getRenderBackendUrl(): string {
  if (process.env.BACKEND_INTERNAL_URL) {
    return process.env.BACKEND_INTERNAL_URL.replace(/\/$/, '');
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  }
  return process.env.NODE_ENV === 'production'
    ? 'https://ipl-auction-backend-495n.onrender.com'
    : 'http://localhost:3001';
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    let token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
    if (!token) {
      const authHeader = req.headers.get('authorization');
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7);
      }
    }

    if (!token) {
      return NextResponse.json(
        { error: 'Authentication required to join an auction room.' },
        { status: 401 }
      );
    }

    const sessionData = await validateSessionToken(token);
    if (!sessionData || !sessionData.user) {
      return NextResponse.json(
        { error: 'Your session is invalid or expired.' },
        { status: 401 }
      );
    }

    const { code: rawCode } = await params;
    const code = (rawCode || '').trim().toUpperCase();
    const body = await req.json().catch(() => ({}));
    const isSpectator = Boolean(body?.is_spectator);

    // 1. Check authoritative backend first if reachable
    const backendUrl = getRenderBackendUrl();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);
      const backendRes = await fetch(`${backendUrl}/api/rooms/${code}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_spectator: isSpectator }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await backendRes.json().catch(() => ({}));
      if (backendRes.ok || backendRes.status === 409 || backendRes.status === 404) {
        return NextResponse.json(data, { status: backendRes.status });
      }
    } catch {
      // Fall back to direct database snapshot capacity check
    }

    // 2. Direct DB snapshot fallback
    const [dbRoom, latestSnap]: [any, any] = await Promise.all([
      db.room.findUnique({ where: { room_code: code } }),
      db.roomSnapshot
        .findFirst({ where: { room_code: code }, orderBy: { created_at: 'desc' } })
        .catch(() => null),
    ]);

    if (!dbRoom) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    if (dbRoom.status === 'terminated') {
      return NextResponse.json(
        { code: 'AUCTION_TERMINATED', error: 'This auction has been terminated.' },
        { status: 409 }
      );
    }

    const snapState = (latestSnap?.state_data as any) || null;
    const resolvedFormat = resolveRoomAuctionFormat({
      roomSportType: dbRoom.sport_type,
      settingsSportType: snapState?.settings?.sport_type,
      settingsAuctionFormat: snapState?.settings?.auction_format,
      roomCode: dbRoom.room_code,
    });
    const isMini = resolvedFormat === 'IPL_2027_MINI';
    const snapParticipants: any[] = Array.isArray(snapState?.participants)
      ? snapState.participants
      : [];
    const existing = snapParticipants.find(
      p => p.id === sessionData.user.id || p.user_id === sessionData.user.id || p.session_id === sessionData.user.id
    );
    const isExistingNonExited =
      Boolean(existing) &&
      !existing.has_exited &&
      existing.participation_status !== 'EXITED' &&
      existing.participation_status !== 'DISQUALIFIED';

    if (isMini && !isSpectator && !isExistingNonExited) {
      const capacity = getMiniAuctionLobbyCapacity(snapParticipants);
      if (capacity.manager_count >= MAX_MINI_AUCTION_MANAGERS) {
        return NextResponse.json(
          {
            allowed: false,
            code: 'ROOM_FULL',
            error: `IPL 2027 Mini Auction room is full (${MAX_MINI_AUCTION_MANAGERS}/${MAX_MINI_AUCTION_MANAGERS} managers). All 10 official franchises are occupied.`,
            ...capacity,
          },
          { status: 409 }
        );
      }
    }

    if (!isExistingNonExited && snapParticipants.length >= MAX_ROOM_PARTICIPANTS) {
      return NextResponse.json(
        {
          allowed: false,
          code: 'ROOM_FULL',
          error: `Room has reached its maximum participant limit (${MAX_ROOM_PARTICIPANTS}).`,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        allowed: true,
        reconnecting: isExistingNonExited,
        room_code: dbRoom.room_code,
        auction_format: resolvedFormat,
        ...(isMini ? getMiniAuctionLobbyCapacity(snapParticipants) : {}),
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Unable to verify room join eligibility' },
      { status: 500 }
    );
  }
}
