import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";

// GET /api/trips — 내 트립 리스트 (네이티브 / 외부 클라이언트 용).
// 웹은 server action listTripsForUser() 직접 호출이라 별도 라우트 없이 동작.
export async function GET() {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const trips = await prisma.trip.findMany({
    where: { userId },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      coverColor: true,
      timezone: true,
      _count: { select: { places: true } },
    },
  });

  return NextResponse.json(
    trips.map((t) => ({
      id: t.id,
      title: t.title,
      startDate: t.startDate.toISOString(),
      endDate: t.endDate.toISOString(),
      coverColor: t.coverColor,
      timezone: t.timezone,
      placesCount: t._count.places,
    })),
  );
}
