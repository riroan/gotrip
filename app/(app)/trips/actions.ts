"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { TRIP_DETAIL_INCLUDE } from "@/lib/serialize-trip";
import { paidSteps, prepTimeline, stepDate } from "@/lib/pretrip-timeline";
import { createTripWithDays, TOO_MANY_DAYS } from "@/lib/trip-create";
import { prisma } from "@/lib/db";
import {
  tripCreateSchema,
  tripUpdateSchema,
  parseDateUtc,
  dayCountInclusive,
  addDaysUtc,
  MAX_TRIP_DAYS,
} from "@/lib/schemas/trip";

const requireUserId = requireUserIdOrLogin;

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
  const result = await createTripWithDays(userId, parsed.data);
  if (!result.ok) return { error: result.error };
  const { trip } = result;

  revalidatePath("/");
  // ?created=1 — 상세 페이지 진입 시 성공 토스트 트리거 (Flash 메시지 대용)
  redirect(`/trips/${trip.id}?created=1`);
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
      // checklists: 아직 체크 안 한 준비물 수 (다가오는 여행 카드에 "준비물 N개 남음")
      _count: {
        select: {
          places: true,
          // '살 것'(현지 쇼핑 메모)은 짐 준비물이 아니라 빼고 셈
          checklists: { where: { done: false, OR: [{ category: null }, { category: { not: "buy" } }] } },
        },
      },
    },
  });
}

// 홈의 가장 가까운 '다가오는 여행' 카드용 — 준비 타임라인에서 다음 할 일 하나 (Today 탭의 '다음 할 일' 첫 줄과 같음)
export async function getNextPrep(tripId: number, daysUntil: number) {
  const userId = await requireUserId();
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    select: {
      startDate: true,
      timezone: true,
      days: { select: { date: true } },
      checklists: { select: { text: true, done: true } },
      expenses: { select: { memo: true, category: true, spentOn: true } },
      bookings: { select: { kind: true } },
    },
  });
  if (!trip) return null;
  const todo = prepTimeline(
    trip.timezone,
    trip.days.length,
    daysUntil,
    [...trip.checklists, ...paidSteps(trip.expenses, trip.startDate.toISOString())],
    trip.bookings.map((b) => b.kind),
    [...new Set(trip.days.map((d) => d.date.getUTCMonth() + 1))],
  ).filter((s) => s.status !== "done");
  if (todo.length === 0) return null;
  const { step, status } = todo[0];
  return { text: step.text, date: status === "now" ? null : stepDate(trip.startDate.toISOString(), step) };
}

// 홈의 "여행 중" 카드용 — 여행지 기준 오늘 Day 의 일정 요약 (몇 곳, 남은 곳, 다음 장소).
export async function getTodaySummary(tripId: number, timezone: string) {
  const userId = await requireUserId();
  let iso: string;
  let nowMin: number;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    iso = `${get("year")}-${get("month")}-${get("day")}`;
    nowMin = Number(get("hour")) * 60 + Number(get("minute"));
  } catch {
    return null;
  }
  const day = await prisma.day.findFirst({
    where: { tripId, trip: { userId }, date: new Date(`${iso}T00:00:00Z`) },
    include: {
      items: {
        orderBy: { order: "asc" },
        select: { startTime: true, durationMin: true, visitedAt: true, place: { select: { name: true, alias: true } } },
      },
    },
  });
  if (!day) return null;
  const left = day.items.filter((it) => !it.visitedAt);
  // Today 탭의 '지금/다음' 과 같은 기준 — 시간이 이미 지난(끝난) 일정은 건너뜀.
  // 예전엔 첫 미방문 일정이라, 오후에 홈을 열면 아침 10시 일정이 '다음' 으로 보였음.
  const toMin = (t: string | null) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? "");
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  };
  const endMin = (it: (typeof left)[number]) => {
    const start = toMin(it.startTime);
    if (Number.isNaN(start)) return Infinity;
    return Math.min(24 * 60 - 1, start + (it.durationMin ?? 60));
  };
  const next = left.find((it) => nowMin < endMin(it));
  return {
    total: day.items.length,
    left: left.length,
    next: next
      ? {
          label: next.place.alias?.trim() || next.place.name,
          startTime: next.startTime,
          // 이미 시작한 일정이면 '지금' (Today 탭 표기와 같게)
          now: Number.isFinite(endMin(next)) && nowMin >= toMin(next.startTime),
        }
      : null,
  };
}

export async function getTripById(id: number) {
  const userId = await requireUserId();
  return prisma.trip.findFirst({ where: { id, userId }, include: TRIP_DETAIL_INCLUDE });
}

export async function deleteTripAction(id: number) {
  const userId = await requireUserId();
  await prisma.trip.deleteMany({ where: { id, userId } });
  revalidatePath("/");
  redirect("/");
}

// 여행 복제 — 같은 도시 재방문용. 장소(별명·메모 포함)·Day 별 일정(시간·소요·메모)·
// 체크리스트(체크 해제)를 복사. 방문 기록·별점과 예약(항공·숙소는 매번 다름)은 복사 안 함.
// 복제 후 편집 화면으로 보내 날짜부터 바로 고치게.
export async function duplicateTripAction(id: number) {
  const userId = await requireUserId();
  const src = await prisma.trip.findFirst({
    where: { id, userId },
    include: {
      days: { orderBy: { order: "asc" }, include: { items: { orderBy: { order: "asc" } } } },
      places: { orderBy: { createdAt: "asc" } },
      checklists: { orderBy: [{ order: "asc" }, { id: "asc" }] },
    },
  });
  if (!src) redirect("/");

  const copy = await prisma.$transaction(async (tx) => {
    const t = await tx.trip.create({
      data: {
        userId,
        title: `${src.title} (복사)`.slice(0, 100),
        startDate: src.startDate,
        endDate: src.endDate,
        timezone: src.timezone,
        notes: src.notes,
        coverColor: src.coverColor,
      },
    });
    const placeIdMap = new Map<number, number>();
    for (const p of src.places) {
      const np = await tx.place.create({
        data: {
          tripId: t.id,
          name: p.name,
          alias: p.alias,
          address: p.address,
          lat: p.lat,
          lng: p.lng,
          category: p.category,
          link: p.link,
          notes: p.notes,
          googlePlaceId: p.googlePlaceId,
        },
      });
      placeIdMap.set(p.id, np.id);
    }
    for (const d of src.days) {
      const nd = await tx.day.create({ data: { tripId: t.id, order: d.order, date: d.date, title: d.title } });
      const items = d.items
        .filter((it) => placeIdMap.has(it.placeId))
        .map((it, i) => ({
          dayId: nd.id,
          placeId: placeIdMap.get(it.placeId)!,
          order: i,
          startTime: it.startTime,
          durationMin: it.durationMin,
          memo: it.memo,
        }));
      if (items.length > 0) await tx.dayItem.createMany({ data: items });
    }
    if (src.checklists.length > 0) {
      await tx.checklistItem.createMany({
        data: src.checklists.map((c, i) => ({
          tripId: t.id,
          text: c.text,
          category: c.category,
          order: i,
        })),
      });
    }
    return t;
  });

  revalidatePath("/");
  redirect(`/trips/${copy.id}/edit?duplicated=1`);
}

// edit-trip-form 에서 호출. deleteTripAction 과 동일 로직이지만 이름 중복 회피.
export async function deleteTripByIdAction(id: number) {
  return deleteTripAction(id);
}

export type TripUpdateState = { error: string | null };

export async function updateTripAction(
  _prev: TripUpdateState,
  formData: FormData,
): Promise<TripUpdateState> {
  const userId = await requireUserId();

  const parsed = tripUpdateSchema.safeParse({
    id: Number(formData.get("id")),
    title: formData.get("title") || undefined,
    startDate: formData.get("startDate") || undefined,
    endDate: formData.get("endDate") || undefined,
    timezone: formData.get("timezone") || undefined,
    coverColor: formData.get("coverColor") || undefined,
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: first?.message ?? "입력을 확인해줘" };
  }
  const input = parsed.data;

  // 소유권 확인 + 현재 기간 파악
  const current = await prisma.trip.findFirst({
    where: { id: input.id, userId },
    include: { days: { orderBy: { order: "asc" }, select: { id: true, order: true } } },
  });
  if (!current) return { error: "여행을 찾을 수 없음" };

  const newStart = input.startDate ?? current.startDate.toISOString().slice(0, 10);
  const newEnd = input.endDate ?? current.endDate.toISOString().slice(0, 10);
  if (newStart > newEnd) return { error: "종료일이 시작일보다 빠를 수 없어" };

  const newDayCount = dayCountInclusive(newStart, newEnd);
  if (newDayCount > MAX_TRIP_DAYS) return { error: TOO_MANY_DAYS };
  const oldDayCount = current.days.length;

  await prisma.$transaction(async (tx) => {
    // 1) Trip 본체 업데이트
    await tx.trip.update({
      where: { id: current.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.startDate !== undefined ? { startDate: parseDateUtc(newStart) } : {}),
        ...(input.endDate !== undefined ? { endDate: parseDateUtc(newEnd) } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.coverColor !== undefined ? { coverColor: input.coverColor ?? null } : {}),
      },
    });

    // 2) Day 동기화
    if (newDayCount > oldDayCount) {
      // 늘어남: 뒤쪽에 새 Day append
      const extra = Array.from({ length: newDayCount - oldDayCount }, (_, i) => ({
        tripId: current.id,
        order: oldDayCount + i,
        date: addDaysUtc(newStart, oldDayCount + i),
      }));
      await tx.day.createMany({ data: extra });
    } else if (newDayCount < oldDayCount) {
      // 줄어듦: order >= newDayCount 인 Day 삭제.
      // 삭제 전에 그 Day 들의 일정(DayItem)을 마지막으로 남는 Day 끝으로 옮김 — 예전엔
      // Cascade 로 시간·메모·방문 기록이 함께 지워졌고, Day 에 없는 Place 를 보여주는 화면이
      // 없어 사실상 데이터 손실이었음. 사용자는 옮겨진 일정을 원하는 날로 다시 드래그.
      const daysToDrop = current.days.filter((d) => d.order >= newDayCount).map((d) => d.id);
      const keepDay = current.days.find((d) => d.order === newDayCount - 1);
      // 날짜 미정으로 빼기: 그 Day 들의 일정(DayItem)만 지움 — 장소(Place)는 남아 '날짜 미정' 목록에 뜸
      const toUnassigned = formData.get("shrinkMode") === "unassigned";
      if (toUnassigned && daysToDrop.length > 0) {
        await tx.dayItem.deleteMany({ where: { dayId: { in: daysToDrop } } });
      } else if (keepDay && daysToDrop.length > 0) {
        const moving = await tx.dayItem.findMany({
          where: { dayId: { in: daysToDrop } },
          orderBy: [{ day: { order: "asc" } }, { order: "asc" }],
          select: { id: true },
        });
        const last = await tx.dayItem.findFirst({
          where: { dayId: keepDay.id },
          orderBy: { order: "desc" },
          select: { order: true },
        });
        let next = (last?.order ?? -1) + 1;
        for (const it of moving) {
          await tx.dayItem.update({ where: { id: it.id }, data: { dayId: keepDay.id, order: next++ } });
        }
      }
      if (daysToDrop.length > 0) {
        await tx.day.deleteMany({ where: { id: { in: daysToDrop } } });
      }
    }

    // 3) 시작일이 바뀐 경우 모든 Day 의 date 를 재계산
    //    (기간이 그대로라도 시프트 가능)
    if (input.startDate !== undefined) {
      const baseline = parseDateUtc(newStart);
      // 남은 Day 다시 조회
      const remain = await tx.day.findMany({
        where: { tripId: current.id },
        orderBy: { order: "asc" },
        select: { id: true, order: true },
      });
      for (const d of remain) {
        const dt = new Date(baseline);
        dt.setUTCDate(dt.getUTCDate() + d.order);
        await tx.day.update({ where: { id: d.id }, data: { date: dt } });
      }
    }
  });

  revalidatePath("/");
  revalidatePath(`/trips/${current.id}`);
  redirect(`/trips/${current.id}?updated=1`);
}
