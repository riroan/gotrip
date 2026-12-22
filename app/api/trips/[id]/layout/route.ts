import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, ApiError, type IdCtx } from "@/lib/api";
import { tripLayoutSchema } from "@/lib/schemas/layout";
import { sanitizeLayout, reconcileLayout } from "@/lib/layout-reconcile";

// PATCH /api/trips/[id]/layout — Day들의 DayItem 배치(순서·소속 Day) reconcile.
// 클라이언트가 원하는 최종 배치를 통째로 보내고 서버가 재조정. 시간·메모는 바꾸지 않고,
// layout 에 빠진 기존 항목도 지우지 않음 (오래된 스냅샷이 다른 기기의 수정을 덮지 않게).
// 트랜잭션 + 2-phase order 쉬프트로 @@unique([dayId, order]) 충돌 방지.
export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const tripId = await idParam(ctx);
  const layout = await parseBody(req, tripLayoutSchema);

  // 소유권 검증 + Day/Place/DayItem 이 이 Trip 에 속하는지 확인
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    include: {
      days: { select: { id: true, items: { select: { id: true } } } },
      places: { select: { id: true } },
    },
  });
  if (!trip) throw notFound();

  const tripDayIds = new Set(trip.days.map((d) => d.id));
  const tripPlaceIds = new Set(trip.places.map((p) => p.id));
  const tripItemIds = new Set(trip.days.flatMap((d) => d.items.map((it) => it.id)));

  // 이 Trip 것이 아닌 Day 는 거부 (요청 자체가 잘못됨).
  for (const d of layout.days) {
    if (!tripDayIds.has(d.dayId)) {
      throw new ApiError(400, "day_not_in_trip", { dayId: d.dayId });
    }
  }

  const days = sanitizeLayout(layout, { placeIds: tripPlaceIds, itemIds: tripItemIds });
  const created = await prisma.$transaction((tx) => reconcileLayout(tx, days));

  return NextResponse.json({ ok: true, created });
});
