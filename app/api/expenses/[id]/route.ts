import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { expenseUpdateSchema } from "@/lib/schemas/expense";

type Ctx = { params: Promise<{ id: string }> };

// DELETE /api/expenses/[id] — 이미 없으면 성공 취급 (오프라인 대기열 중복 재전송 대비)
export async function DELETE(_req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  await prisma.expense.deleteMany({ where: { id, trip: { userId } } });
  return NextResponse.json({ ok: true });
}

// PATCH /api/expenses/[id] — 금액·통화·분류·메모·날짜 수정
export async function PATCH(req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  const parsed = expenseUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const d = parsed.data;
  const res = await prisma.expense.updateMany({
    where: { id, trip: { userId } },
    data: {
      ...(d.amount !== undefined ? { amount: d.amount } : {}),
      ...(d.currency !== undefined ? { currency: d.currency } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.memo !== undefined ? { memo: d.memo || null } : {}),
      ...(d.spentOn !== undefined ? { spentOn: new Date(`${d.spentOn}T00:00:00Z`) } : {}),
    },
  });
  if (res.count === 0) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
