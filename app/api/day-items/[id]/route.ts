import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";

type Ctx = { params: Promise<{ id: string }> };

// DayItem 편집 전용 (order·dayId는 layout API에서). 시간·메모·방문기록 (visitedAt·rating) 만 건드림.
// visitedAt: ISO datetime 문자열 또는 null. rating: 1-5 또는 null.
const dayItemPatchSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  durationMin: z.number().int().min(0).max(24 * 60).optional().nullable(),
  memo: z.string().max(1000).optional().nullable(),
  visitedAt: z.string().datetime().optional().nullable(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
});

async function resolveOwned(itemId: number, userId: number) {
  return prisma.dayItem.findFirst({
    where: { id: itemId, day: { trip: { userId } } },
    select: { id: true },
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { id: raw } = await params;
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  const owned = await resolveOwned(id, userId);
  if (!owned) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = dayItemPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const data = parsed.data;
  const item = await prisma.dayItem.update({
    where: { id },
    data: {
      ...(data.startTime !== undefined ? { startTime: data.startTime } : {}),
      ...(data.durationMin !== undefined ? { durationMin: data.durationMin } : {}),
      ...(data.memo !== undefined ? { memo: data.memo } : {}),
      ...(data.visitedAt !== undefined
        ? { visitedAt: data.visitedAt ? new Date(data.visitedAt) : null }
        : {}),
      ...(data.rating !== undefined ? { rating: data.rating } : {}),
    },
  });
  return NextResponse.json(item);
}

// DELETE /api/day-items/[id] — 일정에서만 빼기. Place 는 남아 "어느 날에도 없는 장소" 로 보임.
// (Place 자체 삭제는 DELETE /api/places/[id])
export async function DELETE(_req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { id: raw } = await params;
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  const owned = await resolveOwned(id, userId);
  // 이미 없으면 성공으로 취급 — 오프라인 대기열 재전송이 중복돼도 실패 토스트가 안 뜨게.
  if (owned) await prisma.dayItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
