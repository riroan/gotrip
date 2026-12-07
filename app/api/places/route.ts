import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { placeCreateSchema } from "@/lib/schemas/place";

export async function POST(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = placeCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const input = parsed.data;

  // Trip 소유권 검증
  const trip = await prisma.trip.findFirst({
    where: { id: input.tripId, userId },
    select: { id: true },
  });
  if (!trip) {
    return NextResponse.json({ error: "trip_not_found" }, { status: 404 });
  }

  const place = await prisma.place.create({
    data: {
      tripId: trip.id,
      name: input.name,
      alias: input.alias || null,
      address: input.address ?? null,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      category: input.category ?? null,
      link: input.link ?? null,
      notes: input.notes ?? null,
      googlePlaceId: input.googlePlaceId ?? null,
    },
  });
  return NextResponse.json(place, { status: 201 });
}
