import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, type IdCtx } from "@/lib/api";

// Day 편집 — v2 일기 (notes) 만 받음. order/date 는 layout/edit-trip 측에서.
// notes 길이 제한 4000 — 한 페이지 일기로 충분, prod 측 mediumtext 한도 안 침범.
const dayPatchSchema = z.object({
  notes: z.string().max(4000).optional().nullable(),
});

export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const owned = await prisma.day.findFirst({ where: { id, trip: { userId } }, select: { id: true } });
  if (!owned) throw notFound();
  const data = await parseBody(req, dayPatchSchema);
  const day = await prisma.day.update({ where: { id }, data: { notes: data.notes } });
  return NextResponse.json(day);
});
