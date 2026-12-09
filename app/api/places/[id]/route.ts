import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, map, type IdCtx } from "@/lib/api";
import { placeUpdateSchema } from "@/lib/schemas/place";

async function assertOwned(id: number, userId: number) {
  const owned = await prisma.place.findFirst({ where: { id, trip: { userId } }, select: { id: true } });
  if (!owned) throw notFound();
}

export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  await assertOwned(id, userId);
  const input = await parseBody(req, placeUpdateSchema);
  const place = await prisma.place.update({
    where: { id },
    data: {
      name: input.name,
      // 빈 별명은 null 로 정규화 (보내지 않았으면 그대로)
      alias: map(input.alias, (a) => a || null),
      address: input.address,
      lat: input.lat,
      lng: input.lng,
      category: input.category,
      link: input.link,
      notes: input.notes,
      googlePlaceId: input.googlePlaceId,
    },
  });
  return NextResponse.json(place);
});

export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  await assertOwned(id, userId);
  await prisma.place.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
