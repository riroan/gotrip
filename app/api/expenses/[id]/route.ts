import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, map, type IdCtx } from "@/lib/api";
import { expenseUpdateSchema } from "@/lib/schemas/expense";

// DELETE /api/expenses/[id] — 이미 없으면 성공 취급 (오프라인 대기열 중복 재전송 대비)
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  await prisma.expense.deleteMany({ where: { id, trip: { userId } } });
  return NextResponse.json({ ok: true });
});

// PATCH /api/expenses/[id] — 금액·통화·분류·메모·날짜 수정
export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const d = await parseBody(req, expenseUpdateSchema);
  const res = await prisma.expense.updateMany({
    where: { id, trip: { userId } },
    data: {
      amount: d.amount,
      currency: d.currency,
      category: d.category,
      memo: map(d.memo, (m) => m || null),
      cash: d.cash,
      spentOn: map(d.spentOn, (s) => new Date(`${s}T00:00:00Z`)),
    },
  });
  if (res.count === 0) throw notFound();
  return NextResponse.json({ ok: true });
});
