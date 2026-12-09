import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, type IdCtx } from "@/lib/api";
import { checklistUpdateSchema } from "@/lib/schemas/checklist";

async function assertOwned(id: number, userId: number) {
  const owned = await prisma.checklistItem.findFirst({ where: { id, trip: { userId } }, select: { id: true } });
  if (!owned) throw notFound();
}

// PATCH /api/checklist/[id] — text / category / done 토글
export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  await assertOwned(id, userId);
  const data = await parseBody(req, checklistUpdateSchema);
  const item = await prisma.checklistItem.update({
    where: { id },
    data: { text: data.text, category: data.category, done: data.done },
  });
  return NextResponse.json(item);
});

export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  await assertOwned(id, userId);
  await prisma.checklistItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
