import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import {
  tripCreateSchema,
  parseDateUtc,
  dayCountInclusive,
} from "@/lib/schemas/trip";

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

// POST /api/trips — 트립 생성. 웹의 createTripAction 과 동일 로직, JSON 으로.
// Trip + Day(N개) 한 트랜잭션에 생성.
export async function POST(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = tripCreateSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first?.message ?? "입력을 확인해줘" },
      { status: 400 },
    );
  }
  const input = parsed.data;
  const days = dayCountInclusive(input.startDate, input.endDate);
  if (days > 365) {
    return NextResponse.json(
      { error: "최대 365일까지만 계획 가능해" },
      { status: 400 },
    );
  }

  const trip = await prisma.$transaction(async (tx) => {
    const t = await tx.trip.create({
      data: {
        userId,
        title: input.title,
        startDate: parseDateUtc(input.startDate),
        endDate: parseDateUtc(input.endDate),
        timezone: input.timezone,
        notes: input.notes ?? null,
        coverColor: input.coverColor ?? null,
      },
    });
    const dayRows = Array.from({ length: days }, (_, i) => {
      const d = parseDateUtc(input.startDate);
      d.setUTCDate(d.getUTCDate() + i);
      return { tripId: t.id, order: i, date: d };
    });
    await tx.day.createMany({ data: dayRows });
    return t;
  });

  return NextResponse.json({
    id: trip.id,
    title: trip.title,
    startDate: trip.startDate.toISOString(),
    endDate: trip.endDate.toISOString(),
    coverColor: trip.coverColor,
    timezone: trip.timezone,
    placesCount: 0,
  });
}
