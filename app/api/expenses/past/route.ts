import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, ApiError } from "@/lib/api";
import { pastSpend } from "@/lib/past-spend";

// GET /api/expenses/past?tripId= — 같은 나라(시간대)로 간 다른 여행 중 가장 최근 것의 하루 평균 지출. 없으면 null
export const GET = withUser(async (req, userId) => {
  const tripId = Number.parseInt(new URL(req.url).searchParams.get("tripId") ?? "", 10);
  if (!Number.isFinite(tripId)) throw new ApiError(400, "invalid");
  const trip = await prisma.trip.findFirst({ where: { id: tripId, userId }, select: { timezone: true } });
  if (!trip) throw new ApiError(404, "not_found");
  const others = await prisma.trip.findMany({
    where: { userId, id: { not: tripId }, timezone: trip.timezone, expenses: { some: {} } },
    orderBy: { startDate: "desc" },
    take: 5,
    select: { title: true, startDate: true, endDate: true, expenses: { select: { amount: true, currency: true, category: true, spentOn: true } } },
  });
  for (const t of others) {
    const past = pastSpend({
      title: t.title,
      startDate: t.startDate.toISOString(),
      endDate: t.endDate.toISOString(),
      expenses: t.expenses.map((e) => ({ ...e, spentOn: e.spentOn.toISOString() })),
    });
    if (past) return NextResponse.json(past);
  }
  return NextResponse.json(null);
});
