import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { tripLayoutSchema } from "@/lib/schemas/layout";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/trips/[id]/layout — Day들의 DayItem 전체 reconcile.
// 클라이언트가 원하는 최종 상태를 통째로 보내고 서버가 diff 없이 재조정.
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

  // 소유권 검증 + Day/Place가 이 Trip에 속하는지 확인
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    include: {
      days: { select: { id: true } },
      places: { select: { id: true } },
    },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const tripDayIds = new Set(trip.days.map((d) => d.id));
  const tripPlaceIds = new Set(trip.places.map((p) => p.id));

  for (const d of layout.days) {
    if (!tripDayIds.has(d.dayId)) {
      return NextResponse.json(
        { error: "day_not_in_trip", dayId: d.dayId },
        { status: 400 },
      );
    }
    for (const it of d.items) {
      if (!tripPlaceIds.has(it.placeId)) {
        return NextResponse.json(
          { error: "place_not_in_trip", placeId: it.placeId },
          { status: 400 },
        );
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    // Phase 1: 영향받는 Day들의 기존 DayItem order 를 -id 로 임시 변환
    // (unique([dayId, order]) 충돌 피하려고).
    const affectedDayIds = layout.days.map((d) => d.dayId);
    const existing = await tx.dayItem.findMany({
      where: { dayId: { in: affectedDayIds } },
      select: { id: true, dayId: true },
    });
    // 각 row 를 임시 order 로 옮김 (개별 update 는 비싸지만 수량 작음)
    for (const row of existing) {
      await tx.dayItem.update({
        where: { id: row.id },
        data: { order: -row.id }, // 반드시 unique (id > 0 이므로 -id 도 unique)
      });
    }

    // Phase 2: 클라이언트 의도대로 upsert
    // - it.id 있으면 update (dayId/order 포함)
    // - 없으면 create
    // - 기존에 있었지만 새 layout 에 없는 DayItem 은 삭제
    const nextIds = new Set<number>();
    for (const d of layout.days) {
      for (let order = 0; order < d.items.length; order += 1) {
        const it = d.items[order];
        if (it.id) {
          nextIds.add(it.id);
          await tx.dayItem.update({
            where: { id: it.id },
            data: {
              dayId: d.dayId,
              placeId: it.placeId,
              order,
              startTime: it.startTime ?? null,
              durationMin: it.durationMin ?? null,
              memo: it.memo ?? null,
            },
          });
        } else {
          const created = await tx.dayItem.create({
            data: {
              dayId: d.dayId,
              placeId: it.placeId,
              order,
              startTime: it.startTime ?? null,
              durationMin: it.durationMin ?? null,
              memo: it.memo ?? null,
            },
          });
          nextIds.add(created.id);
        }
      }
    }

    // 삭제: 기존 DayItem 중 nextIds 에 없는 것
    const toDelete = existing.filter((e) => !nextIds.has(e.id)).map((e) => e.id);
    if (toDelete.length > 0) {
      await tx.dayItem.deleteMany({ where: { id: { in: toDelete } } });
    }
  });

  return NextResponse.json({ ok: true });
}
