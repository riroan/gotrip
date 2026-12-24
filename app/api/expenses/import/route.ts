import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseBody, assertTripOwned } from "@/lib/api";
import { withUserOnce } from "@/lib/once";
import { expenseCreateSchema } from "@/lib/schemas/expense";

// POST /api/expenses/import — 카드 이용내역에서 가져온 경비를 한 번에 (한 건씩 보내면 한 달 치 100건+ 요청)
const schema = z.object({
  tripId: z.number().int().positive(),
  items: z.array(expenseCreateSchema.omit({ tripId: true })).min(1).max(1000),
});

export const POST = withUserOnce(async (req, userId) => {
  const { tripId, items } = await parseBody(req, schema);
  await assertTripOwned(tripId, userId);
  const { count } = await prisma.expense.createMany({
    data: items.map((e) => ({
      tripId,
      amount: e.amount,
      currency: e.currency,
      category: e.category ?? null,
      memo: e.memo || null,
      cash: e.cash ?? false,
      spentOn: new Date(`${e.spentOn}T00:00:00Z`),
    })),
  });
  return NextResponse.json({ count });
});
