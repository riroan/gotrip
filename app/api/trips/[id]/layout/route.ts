import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { tripLayoutSchema } from "@/lib/schemas/layout";
import { sanitizeLayout, reconcileLayout } from "@/lib/layout-reconcile";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/trips/[id]/layout — Day들의 DayItem 배치(순서·소속 Day) reconcile.
// 클라이언트가 원하는 최종 배치를 통째로 보내고 서버가 재조정. 시간·메모는 바꾸지 않고,
// layout 에 빠진 기존 항목도 지우지 않음 (오래된 스냅샷이 다른 기기의 수정을 덮지 않게).
// 트랜잭션 + 2-phase order 쉬프트로 @@unique([dayId, order]) 충돌 방지.
export async function PATCH(req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const { id: raw } = await params;
  const tripId = Number.parseInt(raw, 10);
  if (!Number.isFinite(tripId)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = tripLayoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const layout = parsed.data;

  // 소유권 검증 + Day/Place/DayItem 이 이 Trip 에 속하는지 확인
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    include: {
      days: { select: { id: true, items: { select: { id: true } } } },
      places: { select: { id: true } },
    },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const tripDayIds = new Set(trip.days.map((d) => d.id));
  const tripPlaceIds = new Set(trip.places.map((p) => p.id));
  const tripItemIds = new Set(trip.days.flatMap((d) => d.items.map((it) => it.id)));

  // 이 Trip 것이 아닌 Day 는 거부 (요청 자체가 잘못됨).
  for (const d of layout.days) {
    if (!tripDayIds.has(d.dayId)) {
      return NextResponse.json(
        { error: "day_not_in_trip", dayId: d.dayId },
        { status: 400 },
      );
    }
  }

  const days = sanitizeLayout(layout, { placeIds: tripPlaceIds, itemIds: tripItemIds });
  await prisma.$transaction((tx) => reconcileLayout(tx, days));

  return NextResponse.json({ ok: true });
}
