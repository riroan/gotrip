import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, parseBody, assertTripOwned } from "@/lib/api";
import { placeCreateSchema } from "@/lib/schemas/place";

export const POST = withUser(async (req, userId) => {
  const input = await parseBody(req, placeCreateSchema);
  await assertTripOwned(input.tripId, userId, "trip_not_found");
  const data = {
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
  };
  const place = await prisma.$transaction(async (tx) => {
    const created = await tx.place.create({ data });
    if (input.dayId) {
      // 같은 여행의 Day 인지 확인 — 남의 Day 에 일정을 꽂지 못하게
      const day = await tx.day.findFirst({ where: { id: input.dayId, tripId: input.tripId }, select: { id: true } });
      if (day) {
        const last = await tx.dayItem.findFirst({ where: { dayId: day.id }, orderBy: { order: "desc" }, select: { order: true } });
        await tx.dayItem.create({ data: { dayId: day.id, placeId: created.id, order: (last?.order ?? -1) + 1 } });
      }
    }
    return created;
  });
  return NextResponse.json(place, { status: 201 });
});
