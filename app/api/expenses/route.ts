import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody, assertTripOwned } from "@/lib/api";
import { withUserOnce } from "@/lib/once";
import { expenseCreateSchema } from "@/lib/schemas/expense";

// POST /api/expenses — 경비 추가
export const POST = withUserOnce(async (req, userId) => {
  const input = await parseBody(req, expenseCreateSchema);
  await assertTripOwned(input.tripId, userId);
  const e = await prisma.expense.create({
    data: {
      tripId: input.tripId,
      amount: input.amount,
      currency: input.currency,
      category: input.category ?? null,
      memo: input.memo || null,
      cash: input.cash ?? false,
      spentOn: new Date(`${input.spentOn}T00:00:00Z`),
    },
  });
  return NextResponse.json({ ...e, spentOn: e.spentOn.toISOString() });
});
