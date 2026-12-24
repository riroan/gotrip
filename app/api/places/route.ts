import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody, assertTripOwned } from "@/lib/api";
import { withUserOnce } from "@/lib/once";
import { placeCreateSchema } from "@/lib/schemas/place";

export const POST = withUserOnce(async (req, userId) => {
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
    let dayItemId: number | null = null; // 화면의 임시 일정과 짝지을 진짜 id
    if (input.dayId) {
      // 같은 여행의 Day 인지 확인 — 남의 Day 에 일정을 꽂지 못하게
      const day = await tx.day.findFirst({ where: { id: input.dayId, tripId: input.tripId }, select: { id: true } });
      if (day) {
        const items = await tx.dayItem.findMany({ where: { dayId: day.id }, orderBy: { order: "desc" }, select: { id: true, order: true, startTime: true } });
        const startTime = input.startTime ?? null;
        // 시각이 있으면 그보다 늦은 일정들 앞자리 — (dayId, order) 가 유일해서 뒤에서부터 한 칸씩 미룸
        const later = startTime ? items.filter((it) => it.startTime && it.startTime > startTime).at(-1) : undefined;
        if (later) for (const it of items.filter((x) => x.order >= later.order)) await tx.dayItem.update({ where: { id: it.id }, data: { order: it.order + 1 } });
        const item = await tx.dayItem.create({ data: { dayId: day.id, placeId: created.id, order: later?.order ?? (items[0]?.order ?? -1) + 1, startTime } });
        dayItemId = item.id;
      }
    }
    return { ...created, dayItemId };
  });
  return NextResponse.json(place, { status: 201 });
});
