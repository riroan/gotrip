import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { bookingUpdateSchema } from "@/lib/schemas/booking";

type Ctx = { params: Promise<{ id: string }> };

async function resolveOwned(itemId: number, userId: number) {
  return prisma.booking.findFirst({
    where: { id: itemId, trip: { userId } },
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
  const parsed = bookingUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const data = parsed.data;
  const booking = await prisma.booking.update({
    where: { id },
    data: {
      ...(data.kind !== undefined ? { kind: data.kind } : {}),
      ...(data.title !== undefined ? { title: data.title } : {}),
      // 시각을 새로 받으면 벽시계 방식으로 전환 (클라이언트는 항상 벽시계로 보냄).
      ...(data.startAt !== undefined
        ? { startAt: new Date(data.startAt), localTime: true }
        : {}),
      ...(data.endAt !== undefined
        ? { endAt: data.endAt ? new Date(data.endAt) : null }
        : {}),
      ...(data.location !== undefined ? { location: data.location } : {}),
      ...(data.code !== undefined ? { code: data.code } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
  });
  return NextResponse.json(booking);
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

  await prisma.booking.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
