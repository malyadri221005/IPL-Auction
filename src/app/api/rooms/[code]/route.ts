import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { MAX_MINI_AUCTION_MANAGERS, MAX_ROOM_PARTICIPANTS } from '@/shared/constants';
import { getMiniAuctionLobbyCapacity, resolveRoomAuctionFormat } from '@/shared/ipl-2027-mini-backend';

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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code: rawCode } = await params;
    const code = (rawCode || '').toUpperCase();
    const backendUrl = getRenderBackendUrl();

    // Check Render backend first
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);
      const backendRes = await fetch(`${backendUrl}/api/rooms/${code}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (backendRes.ok) {
        const data = await backendRes.json().catch(() => ({}));
        return NextResponse.json(data, { status: 200 });
      }
    } catch {}

    // Check direct database record
    const [dbRoom, latestSnap]: [any, any] = await Promise.all([
      db.room.findUnique({ where: { room_code: code } }),
      db.roomSnapshot
        .findFirst({ where: { room_code: code }, orderBy: { created_at: 'desc' } })
        .catch(() => null),
    ]);

    if (dbRoom) {
      const snapState = (latestSnap?.state_data as any) || null;
      const resolvedFormat = resolveRoomAuctionFormat({
        roomSportType: dbRoom.sport_type,
        settingsSportType: snapState?.settings?.sport_type,
        settingsAuctionFormat: snapState?.settings?.auction_format,
        roomCode: dbRoom.room_code,
      });
      const isMini = resolvedFormat === 'IPL_2027_MINI';
      const snapParticipants = Array.isArray(snapState?.participants) ? snapState.participants : [];
      const miniCapacity = isMini ? getMiniAuctionLobbyCapacity(snapParticipants) : null;
      return NextResponse.json({
        exists: true,
        room_code: dbRoom.room_code,
        name: dbRoom.name,
        status: dbRoom.status,
        phase: dbRoom.status === 'terminated' ? 'terminated' : dbRoom.status === 'completed' ? 'completed' : 'lobby',
        sport_type: dbRoom.sport_type || 'IPL',
        auction_format: resolvedFormat,
        participants_count: snapParticipants.length || 1,
        manager_count: miniCapacity ? miniCapacity.manager_count : (snapParticipants.length || 1),
        max_managers: isMini ? MAX_MINI_AUCTION_MANAGERS : MAX_ROOM_PARTICIPANTS,
        available_franchises_count: miniCapacity ? miniCapacity.available_franchises_count : undefined,
        is_full: miniCapacity ? miniCapacity.is_full : false,
        termination_reason: dbRoom.termination_reason ?? null,
        terminated_at: dbRoom.terminated_at ? new Date(dbRoom.terminated_at).getTime() : null,
        terminated_by_system: Boolean(dbRoom.terminated_by_system),
      }, { status: 200 });
    }

    return NextResponse.json({ exists: false, error: 'Room not found' }, { status: 404 });
  } catch (err: any) {
    return NextResponse.json(
      { exists: false, error: 'Unable to communicate with auction database' },
      { status: 502 }
    );
  }
}
