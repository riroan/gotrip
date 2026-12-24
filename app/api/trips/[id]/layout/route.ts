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

  // 새 항목은 임시 id 로 한 번만 만듦 — 앱이 답을 못 받고 다시 보낸 배치가 같은 장소를 또 넣지 않게
  const itemKey = (tempId: number) => `item:${tempId}`;
  const tempIds = layout.days.flatMap((d) => d.items.flatMap((it) => (it.id == null && it.tempId != null ? [it.tempId] : [])));
  const made = tempIds.length
    ? await prisma.onceKey.findMany({ where: { userId, key: { in: tempIds.map(itemKey) } }, select: { key: true, result: true } })
    : [];
  const madeId = new Map(made.map((m) => [m.key, Number(m.result)]));
  const known = layout.days.map((d) => ({
    ...d,
    items: d.items.map((it) => (it.id == null && it.tempId != null && madeId.has(itemKey(it.tempId)) ? { ...it, id: madeId.get(itemKey(it.tempId)) } : it)),
  }));

  const days = sanitizeLayout({ days: known }, { placeIds: tripPlaceIds, itemIds: tripItemIds });
  const fresh = await prisma.$transaction(async (tx) => {
    const list = await reconcileLayout(tx, days);
    if (list.length > 0) await tx.onceKey.createMany({ data: list.map((c) => ({ userId, key: itemKey(c.tempId), result: c.id })), skipDuplicates: true });
    return list;
  });
  const created = [...fresh, ...tempIds.flatMap((t) => (madeId.has(itemKey(t)) ? [{ tempId: t, id: madeId.get(itemKey(t))! }] : []))];

  return NextResponse.json({ ok: true, created });
});
