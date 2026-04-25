import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { checklistCreateSchema } from "@/lib/schemas/checklist";

// POST /api/checklist — 새 ChecklistItem 추가. order 는 서버가 할당 (max + 1).
export async function POST(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = checklistCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const input = parsed.data;

  // 소유권 확인
  const trip = await prisma.trip.findFirst({
    where: { id: input.tripId, userId },
    select: { id: true },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // 같은 trip 내 마지막 order + 1.
  const last = await prisma.checklistItem.findFirst({
    where: { tripId: input.tripId },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const nextOrder = (last?.order ?? -1) + 1;

  const item = await prisma.checklistItem.create({
    data: {
      tripId: input.tripId,
      text: input.text,
      category: input.category ?? null,
      order: nextOrder,
    },
  });
  return NextResponse.json(item);
}
