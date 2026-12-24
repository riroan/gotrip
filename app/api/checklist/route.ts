import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody, assertTripOwned } from "@/lib/api";
import { withUserOnce } from "@/lib/once";
import { checklistCreateSchema } from "@/lib/schemas/checklist";

// POST /api/checklist — 새 ChecklistItem 추가. order 는 서버가 할당 (max + 1).
export const POST = withUserOnce(async (req, userId) => {
  const input = await parseBody(req, checklistCreateSchema);
  await assertTripOwned(input.tripId, userId);
  const last = await prisma.checklistItem.findFirst({
    where: { tripId: input.tripId },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const item = await prisma.checklistItem.create({
    data: {
      tripId: input.tripId,
      text: input.text,
      category: input.category ?? null,
      done: input.done ?? false,
      order: (last?.order ?? -1) + 1,
    },
  });
  return NextResponse.json(item);
});
