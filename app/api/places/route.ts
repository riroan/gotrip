import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, parseBody, assertTripOwned } from "@/lib/api";
import { placeCreateSchema } from "@/lib/schemas/place";

export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, placeCreateSchema);
  await assertTripOwned(input.tripId, userId, "trip_not_found");
  const place = await prisma.place.create({
    data: {
      tripId: input.tripId,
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
});
