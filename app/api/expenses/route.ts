import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { expenseCreateSchema } from "@/lib/schemas/expense";

// POST /api/expenses — 경비 추가
export async function POST(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const parsed = expenseCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const input = parsed.data;
  const trip = await prisma.trip.findFirst({ where: { id: input.tripId, userId }, select: { id: true } });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const e = await prisma.expense.create({
    data: {
      tripId: input.tripId,
      amount: input.amount,
      currency: input.currency,
      category: input.category ?? null,
      memo: input.memo || null,
      spentOn: new Date(`${input.spentOn}T00:00:00Z`),
    },
  });
  return NextResponse.json({ ...e, spentOn: e.spentOn.toISOString() });
}
