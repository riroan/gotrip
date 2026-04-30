import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";

type Ctx = { params: Promise<{ id: string }> };

// Day 편집 — v2 일기 (notes) 만 받음. order/date 는 layout/edit-trip 측에서.
// notes 길이 제한 4000 — 한 페이지 일기로 충분, prod 측 mediumtext 한도 안 침범.
const dayPatchSchema = z.object({
  notes: z.string().max(4000).optional().nullable(),
});

async function resolveOwned(dayId: number, userId: number) {
  return prisma.day.findFirst({
    where: { id: dayId, trip: { userId } },
    select: { id: true },
  });
}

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
  const parsed = dayPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const data = parsed.data;
  const day = await prisma.day.update({
    where: { id },
    data: {
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
  });
  return NextResponse.json(day);
}
