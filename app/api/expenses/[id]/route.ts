import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";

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
