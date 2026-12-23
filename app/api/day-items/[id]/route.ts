import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, map, type IdCtx } from "@/lib/api";

// DayItem 편집 전용 (order·dayId는 layout API에서). 시간·메모·방문기록 (visitedAt·rating) 만 건드림.
// visitedAt: ISO datetime 문자열 또는 null. rating: 1-5 또는 null.
const dayItemPatchSchema = z.object({
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable(),
  durationMin: z.number().int().min(0).max(24 * 60).optional().nullable(),
  memo: z.string().max(1000).optional().nullable(),
  visitedAt: z.string().datetime().optional().nullable(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
});

async function isOwned(id: number, userId: number) {
  return !!(await prisma.dayItem.findFirst({ where: { id, day: { trip: { userId } } }, select: { id: true } }));
}

export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  if (!(await isOwned(id, userId))) throw notFound();
  const data = await parseBody(req, dayItemPatchSchema);
  const item = await prisma.dayItem.update({
    where: { id },
    data: {
      startTime: data.startTime,
      durationMin: data.durationMin,
      memo: data.memo,
      visitedAt: map(data.visitedAt, (v) => (v ? new Date(v) : null)),
      rating: data.rating,
    },
  });
  return NextResponse.json(item);
});

// DELETE /api/day-items/[id] — 일정에서만 빼기. Place 는 남아 "어느 날에도 없는 장소" 로 보임.
// (Place 자체 삭제는 DELETE /api/places/[id])
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  // 이미 없으면 성공으로 취급 — 오프라인 대기열 재전송이 중복돼도 실패 토스트가 안 뜨게.
  if (await isOwned(id, userId)) await prisma.dayItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
