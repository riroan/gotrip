import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, map, type IdCtx } from "@/lib/api";
import { bookingUpdateSchema } from "@/lib/schemas/booking";

async function assertOwned(id: number, userId: number) {
  const owned = await prisma.booking.findFirst({ where: { id, trip: { userId } }, select: { id: true } });
  if (!owned) throw notFound();
}

export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  await assertOwned(id, userId);
  const data = await parseBody(req, bookingUpdateSchema);
  const booking = await prisma.booking.update({
    where: { id },
    data: {
      kind: data.kind,
      title: data.title,
      // 시각을 새로 받으면 벽시계 방식으로 전환 (클라이언트는 항상 벽시계로 보냄).
      ...(data.startAt !== undefined ? { startAt: new Date(data.startAt), localTime: true } : {}),
      endAt: map(data.endAt, (v) => (v ? new Date(v) : null)),
      location: data.location,
      code: data.code,
      notes: data.notes,
    },
  });
  return NextResponse.json(booking);
});

export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  await assertOwned(id, userId);
  await prisma.booking.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
