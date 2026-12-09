// 여행 생성 — Trip + Day(0..N-1) 를 한 트랜잭션으로. 웹 서버 액션(createTripAction)과
// POST /api/trips(네이티브·외부 클라이언트)가 같은 로직을 쓰도록.
import { prisma } from "@/lib/db";
import {
  type TripCreateInput,
  parseDateUtc,
  dayCountInclusive,
  addDaysUtc,
  MAX_TRIP_DAYS,
} from "@/lib/schemas/trip";

export const TOO_MANY_DAYS = `최대 ${MAX_TRIP_DAYS}일까지만 계획 가능해`;

export async function createTripWithDays(userId: number, input: TripCreateInput) {
  const days = dayCountInclusive(input.startDate, input.endDate);
  if (days > MAX_TRIP_DAYS) return { ok: false as const, error: TOO_MANY_DAYS };
  const trip = await prisma.$transaction(async (tx) => {
    const t = await tx.trip.create({
      data: {
        userId,
        title: input.title,
        startDate: parseDateUtc(input.startDate),
        endDate: parseDateUtc(input.endDate),
        timezone: input.timezone,
        notes: input.notes ?? null,
        coverColor: input.coverColor ?? null,
      },
    });
    await tx.day.createMany({
      data: Array.from({ length: days }, (_, i) => ({
        tripId: t.id,
        order: i,
        date: addDaysUtc(input.startDate, i),
      })),
    });
    return t;
  });
  return { ok: true as const, trip };
}
