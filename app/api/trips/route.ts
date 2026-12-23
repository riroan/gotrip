import { NextResponse } from "next/server";
import { readJsonLimited } from "@/lib/body";
import { prisma } from "@/lib/db";
import { withUser, errorResponse } from "@/lib/api";
import { tripCreateSchema } from "@/lib/schemas/trip";
import { createTripWithDays } from "@/lib/trip-create";

type TripRow = {
  id: number;
  title: string;
  startDate: Date;
  endDate: Date;
  coverColor: string | null;
  timezone: string;
};

const toJson = (t: TripRow, placesCount: number) => ({
  id: t.id,
  title: t.title,
  startDate: t.startDate.toISOString(),
  endDate: t.endDate.toISOString(),
  coverColor: t.coverColor,
  timezone: t.timezone,
  placesCount,
});

// GET /api/trips — 내 트립 리스트 (네이티브 / 외부 클라이언트 용).
// 웹은 server action listTripsForUser() 직접 호출이라 별도 라우트 없이 동작.
export const GET = withUser(async (_req, userId) => {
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
  return NextResponse.json(trips.map((t) => toJson(t, t._count.places)));
});

// POST /api/trips — 트립 생성. 웹의 createTripAction 과 같은 로직(lib/trip-create.ts), JSON 으로.
export const POST = withUser(async (req, userId) => {
  const parsed = tripCreateSchema.safeParse(await readJsonLimited(req));
  if (!parsed.success) {
    // 이 라우트는 첫 검증 메시지를 error 로 돌려줌 (기존 응답 형태 유지)
    return errorResponse(400, parsed.error.issues[0]?.message ?? "입력을 확인해줘");
  }
  const result = await createTripWithDays(userId, parsed.data);
  if (!result.ok) return errorResponse(400, result.error);
  return NextResponse.json(toJson(result.trip, 0));
});
