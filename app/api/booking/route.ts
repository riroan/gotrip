import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { bookingCreateSchema } from "@/lib/schemas/booking";

export async function POST(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = bookingCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  const input = parsed.data;

  const trip = await prisma.trip.findFirst({
    where: { id: input.tripId, userId },
    select: { id: true },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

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
}
