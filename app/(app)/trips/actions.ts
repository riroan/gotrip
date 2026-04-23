"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import {
  tripCreateSchema,
  parseDateUtc,
  dayCountInclusive,
} from "@/lib/schemas/trip";

async function requireUserId(): Promise<number> {
  const h = await headers();
  const raw = h.get("x-user-id");
  const id = raw ? Number.parseInt(raw, 10) : NaN;
  if (!Number.isFinite(id)) {
    // proxy.ts가 x-user-id 주입하므로 여기 도달 시점에서는 인증된 상태.
    // 안전망으로 /login 리다이렉트.
    redirect("/login");
  }
  return id;
}

export type TripCreateState = { error: string | null };

export async function createTripAction(
  _prev: TripCreateState,
  formData: FormData,
): Promise<TripCreateState> {
  const userId = await requireUserId();

  const parsed = tripCreateSchema.safeParse({
    title: formData.get("title"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    timezone: formData.get("timezone") || "Asia/Seoul",
    notes: formData.get("notes") || undefined,
    coverColor: formData.get("coverColor") || undefined,
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: first?.message ?? "입력을 확인해줘" };
  }
  const input = parsed.data;
  const days = dayCountInclusive(input.startDate, input.endDate);
  if (days > 365) {
    return { error: "최대 365일까지만 계획 가능해" };
  }

  // Trip 생성 + Day 0..N-1 자동 생성을 한 트랜잭션으로.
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
    const dayRows = Array.from({ length: days }, (_, i) => {
      const d = parseDateUtc(input.startDate);
      d.setUTCDate(d.getUTCDate() + i);
      return { tripId: t.id, order: i, date: d };
    });
    await tx.day.createMany({ data: dayRows });
    return t;
  });

  revalidatePath("/");
  redirect(`/trips/${trip.id}`);
}

export async function listTripsForUser() {
  const userId = await requireUserId();
  return prisma.trip.findMany({
    where: { userId },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      coverColor: true,
      timezone: true,
      _count: { select: { places: true } },
    },
  });
}

export async function getTripById(id: number) {
  const userId = await requireUserId();
  return prisma.trip.findFirst({
    where: { id, userId },
    include: {
      days: {
        orderBy: { order: "asc" },
        include: { items: { include: { place: true }, orderBy: { order: "asc" } } },
      },
      places: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function deleteTripAction(id: number) {
  const userId = await requireUserId();
  await prisma.trip.deleteMany({ where: { id, userId } });
  revalidatePath("/");
  redirect("/");
}
