import { z } from "zod";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, type IdCtx } from "@/lib/api";
import { serializeTrip, TRIP_DETAIL_INCLUDE } from "@/lib/serialize-trip";

// GET /api/trips/[id] — client refetch 용 JSON.
// 서버 컴포넌트가 초기 로드하고, 드래그·편집 후 invalidate 로 재조회.
export const GET = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const trip = await prisma.trip.findFirst({ where: { id, userId }, include: TRIP_DETAIL_INCLUDE });
  if (!trip) throw notFound();
  return NextResponse.json(serializeTrip(trip));
});

// PATCH /api/trips/[id] { notes } — 여행 메모만 (제목·기간 등은 편집 화면의 서버 액션).
const notesSchema = z.object({ notes: z.string().max(5000).nullable() });

export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const { notes } = await parseBody(req, notesSchema);
  const res = await prisma.trip.updateMany({
    where: { id, userId },
    data: { notes: notes?.trim() || null },
  });
  if (res.count === 0) throw notFound();
  return NextResponse.json({ ok: true });
});

// DELETE /api/trips/[id] — 트립 삭제. Day / DayItem / Place 등 cascade 삭제.
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const result = await prisma.trip.deleteMany({ where: { id, userId } });
  if (result.count === 0) throw notFound();
  revalidatePath("/");
  return new Response(null, { status: 204 });
});
