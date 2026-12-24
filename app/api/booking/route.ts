import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody, assertTripOwned } from "@/lib/api";
import { withUserOnce } from "@/lib/once";
import { bookingCreateSchema } from "@/lib/schemas/booking";

export const POST = withUserOnce(async (req, userId) => {
  const input = await parseBody(req, bookingCreateSchema);
  await assertTripOwned(input.tripId, userId);
  const booking = await prisma.booking.create({
    data: {
      tripId: input.tripId,
      kind: input.kind,
      title: input.title,
      startAt: new Date(input.startAt),
      endAt: input.endAt ? new Date(input.endAt) : null,
      localTime: true,
      location: input.location ?? null,
      code: input.code ?? null,
      notes: input.notes ?? null,
    },
  });
  return NextResponse.json(booking);
});
