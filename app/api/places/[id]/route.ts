import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { placeUpdateSchema } from "@/lib/schemas/place";

type Ctx = { params: Promise<{ id: string }> };

async function resolveOwnedPlace(placeId: number, userId: number) {
  return prisma.place.findFirst({
    where: { id: placeId, trip: { userId } },
    select: { id: true, tripId: true },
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

  const owned = await resolveOwnedPlace(id, userId);
  if (!owned) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = placeUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const input = parsed.data;

  const place = await prisma.place.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.alias !== undefined ? { alias: input.alias || null } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.lat !== undefined ? { lat: input.lat } : {}),
      ...(input.lng !== undefined ? { lng: input.lng } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.link !== undefined ? { link: input.link } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.googlePlaceId !== undefined ? { googlePlaceId: input.googlePlaceId } : {}),
    },
  });
  return NextResponse.json(place);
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
  const owned = await resolveOwnedPlace(id, userId);
  if (!owned) return NextResponse.json({ error: "not_found" }, { status: 404 });

  await prisma.place.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
