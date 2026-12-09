import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, notFound, type IdCtx } from "@/lib/api";
import { bookingsToIcs } from "@/lib/ics";
import { serializeBooking } from "@/lib/serialize-trip";

// GET /api/trips/[id]/calendar — 예약 전체를 .ics 로. iOS Safari/PWA 에서 열면 캘린더 "모두 추가" 시트.
export const GET = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const trip = await prisma.trip.findFirst({
    where: { id, userId },
    select: { title: true, bookings: { orderBy: { startAt: "asc" } } },
  });
  if (!trip) throw notFound();

  const ics = bookingsToIcs(trip.title, trip.bookings.map(serializeBooking));
  const filename = encodeURIComponent(`${trip.title.replace(/[\\/:*?"<>|]/g, "_")} 예약.ics`);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename*=UTF-8''${filename}`,
      "Cache-Control": "private, no-store",
    },
  });
});
