import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { revalidatePath } from "next/cache";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/trips/[id] — client refetch 용 JSON.
// 서버 컴포넌트가 초기 로드하고, 드래그·편집 후 invalidate 로 재조회.
export async function GET(_req: Request, { params }: Ctx) {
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

  const trip = await prisma.trip.findFirst({
    where: { id, userId },
    include: {
      days: {
        orderBy: { order: "asc" },
        include: { items: { orderBy: { order: "asc" } } },
      },
      places: { orderBy: { createdAt: "desc" } },
      checklists: { orderBy: [{ order: "asc" }, { id: "asc" }] },
      bookings: { orderBy: { startAt: "asc" } },
      expenses: { orderBy: [{ spentOn: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const serialized: TripDetail = {
    id: trip.id,
    title: trip.title,
    startDate: trip.startDate.toISOString(),
    endDate: trip.endDate.toISOString(),
    timezone: trip.timezone,
    coverColor: trip.coverColor,
    notes: trip.notes,
    days: trip.days.map((d) => ({
      id: d.id,
      date: d.date.toISOString(),
      order: d.order,
      notes: d.notes,
      items: d.items.map((it) => ({
        id: it.id,
        placeId: it.placeId,
        order: it.order,
        startTime: it.startTime,
        durationMin: it.durationMin,
        memo: it.memo,
        visitedAt: it.visitedAt ? it.visitedAt.toISOString() : null,
        rating: it.rating,
      })),
    })),
    places: trip.places.map((p) => ({
      id: p.id,
      name: p.name,
      alias: p.alias,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      category: p.category,
      link: p.link,
      notes: p.notes,
      googlePlaceId: p.googlePlaceId,
    })),
    checklists: trip.checklists.map((c) => ({
      id: c.id,
      text: c.text,
      category: c.category,
      done: c.done,
      order: c.order,
    })),
    bookings: trip.bookings.map((b) => ({
      id: b.id,
      kind: b.kind,
      title: b.title,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt ? b.endAt.toISOString() : null,
      localTime: b.localTime,
      location: b.location,
      code: b.code,
      notes: b.notes,
    })),
    expenses: trip.expenses.map((e) => ({
      id: e.id,
      amount: e.amount,
      currency: e.currency,
      category: e.category,
      memo: e.memo,
      spentOn: e.spentOn.toISOString(),
    })),
  };

  return NextResponse.json(serialized);
}

// DELETE /api/trips/[id] — 트립 삭제. Day / DayItem / Place 모두 cascade 삭제.
// PATCH /api/trips/[id] { notes } — 여행 메모만 (제목·기간 등은 편집 화면의 서버 액션).
const notesSchema = z.object({ notes: z.string().max(5000).nullable() });

export async function PATCH(req: Request, { params }: Ctx) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  const parsed = notesSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const res = await prisma.trip.updateMany({
    where: { id, userId },
    data: { notes: parsed.data.notes?.trim() || null },
  });
  if (res.count === 0) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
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
  const result = await prisma.trip.deleteMany({ where: { id, userId } });
  if (result.count === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  revalidatePath("/");
  return new Response(null, { status: 204 });
}
