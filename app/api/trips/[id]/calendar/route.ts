import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { bookingsToIcs } from "@/lib/ics";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/trips/[id]/calendar — 예약 전체를 .ics 로. iOS Safari/PWA 에서 열면 캘린더 "모두 추가" 시트.
export async function GET(_req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { id: raw } = await params;
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });

  const trip = await prisma.trip.findFirst({
    where: { id, userId },
    select: { title: true, bookings: { orderBy: { startAt: "asc" } } },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const ics = bookingsToIcs(
    trip.title,
    trip.bookings.map((b) => ({
      id: b.id,
      kind: b.kind,
      title: b.title,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt ? b.endAt.toISOString() : null,
      localTime: b.localTime,
      location: b.location,
      code: b.code,
      notes: b.notes,
    })),
  );
  const filename = encodeURIComponent(`${trip.title.replace(/[\\/:*?"<>|]/g, "_")} 예약.ics`);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
    },
  });
}
