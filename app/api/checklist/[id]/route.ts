import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { checklistUpdateSchema } from "@/lib/schemas/checklist";

type Ctx = { params: Promise<{ id: string }> };

async function resolveOwned(itemId: number, userId: number) {
  return prisma.checklistItem.findFirst({
    where: { id: itemId, trip: { userId } },
    select: { id: true },
  });
}

// PATCH /api/checklist/[id] — text / category / done 토글
export async function PATCH(req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { id: raw } = await params;
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  const owned = await resolveOwned(id, userId);
  if (!owned) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = checklistUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const data = parsed.data;
  const item = await prisma.checklistItem.update({
    where: { id },
    data: {
      ...(data.text !== undefined ? { text: data.text } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.done !== undefined ? { done: data.done } : {}),
    },
  });
  return NextResponse.json(item);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { id: raw } = await params;
  const id = Number.parseInt(raw, 10);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  const owned = await resolveOwned(id, userId);
  if (!owned) return NextResponse.json({ error: "not_found" }, { status: 404 });

  await prisma.checklistItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
