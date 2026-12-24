import { NextResponse } from "next/server";
import { withUser, errorResponse } from "@/lib/api";
import { readTextLimited } from "@/lib/body";
import { prisma } from "@/lib/db";
import { rateLimitHit, rateLimitStatus } from "@/lib/rate-limit";
import { backupSchema, type BackupTrip } from "@/lib/schemas/backup";
import { placeCategory } from "@/lib/schemas/place";
import { expenseCategory } from "@/lib/schemas/expense";
import { parsePlan } from "@/lib/budget-plan";
import { dayCountInclusive } from "@/lib/day-count";
import { safeHttpUrl } from "@/lib/utils";
import type { Prisma } from "@/lib/generated/prisma/client";

// POST /api/import — 백업 파일(/api/export)로 여행 되살리기. 기존 여행은 절대 덮어쓰지 않고 항상 새 여행으로.
// 같은 제목·시작일 여행이 이미 있으면 제목에 '(복원)'. 파일은 5MB까지, 사용자당 10분에 5번.
const MAX_BYTES = 5 * 1024 * 1024;

export const POST = withUser(async (req, userId) => {
  const key = `import:${userId}`;
  if (rateLimitStatus(key, 5).limited)
    return errorResponse(429, "rate_limited");
  rateLimitHit(key, 10 * 60 * 1000);

  const text = await readTextLimited(req, MAX_BYTES);
  if (text === null) return errorResponse(413, "too_large");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return errorResponse(400, "not_json");
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) return errorResponse(400, "not_backup");

  const existing = await prisma.trip.findMany({
    where: { userId },
    select: { title: true, startDate: true },
  });
  const taken = new Set(
    existing.map((t) => `${t.title}|${t.startDate.toISOString().slice(0, 10)}`),
  );

  // 파일 전체를 한 트랜잭션으로 — 중간에 실패하면 아무것도 안 남아 다시 시도해도 중복이 안 생김
  const created = await prisma.$transaction(
    async (tx) => {
      const ids: number[] = [];
      for (const t of parsed.data.trips) {
        const title = taken.has(`${t.title}|${t.startDate.slice(0, 10)}`)
          ? `${t.title} (복원)`.slice(0, 100)
          : t.title;
        ids.push(await restoreTrip(tx, userId, { ...t, title }));
      }
      return ids;
    },
    { timeout: 120_000 },
  );
  return NextResponse.json(
    { restored: created.length, ids: created },
    { status: 201 },
  );
});

const planJson = (p: BackupTrip["budgetPlan"]) => {
  const v = p ? parsePlan(JSON.stringify(p)) : null;
  return v ? JSON.stringify(v) : null;
};
const d = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);
const dt = (s: string | null | undefined) => {
  if (!s) return null;
  const v = new Date(s);
  return Number.isNaN(v.getTime()) ? null : v;
};

// 앱이 쓰는 값만 — 손으로 고친 파일의 낯선 분류는 비우거나 '기타'로
const placeCat = (c: string | null | undefined) =>
  placeCategory.safeParse(c ?? null).success ? (c ?? null) : null;
const expenseCat = (c: string | null | undefined) =>
  c == null ? null : expenseCategory.safeParse(c).success ? c : "etc";

async function restoreTrip(
  tx: Prisma.TransactionClient,
  userId: number,
  t: BackupTrip,
): Promise<number> {
  const trip = await tx.trip.create({
    data: {
      userId,
      title: t.title,
      startDate: d(t.startDate),
      endDate: d(t.endDate),
      timezone: t.timezone,
      coverColor: t.coverColor ?? null,
      budgetAmount: t.budgetAmount ?? null,
      budgetCurrency: t.budgetCurrency ?? null,
      // 아는 분류만 남김
      budgetPlan: planJson(t.budgetPlan),
      stayOptions: t.stayOptions?.length ? JSON.stringify(t.stayOptions) : null,
      walletCashIn: t.walletCashIn ?? null,
      notes: t.notes ?? null,
    },
  });
  // 장소: 파일 속 id → 새 id
  const placeId = new Map<number, number>();
  // 파일은 최근에 담은 순 — 거꾸로 넣어야 되살린 뒤에도 같은 순서
  for (const p of [...t.places].reverse()) {
    const np = await tx.place.create({
      data: {
        tripId: trip.id,
        name: p.name,
        alias: p.alias || null,
        address: p.address ?? null,
        lat: p.lat ?? null,
        lng: p.lng ?? null,
        category: placeCat(p.category),
        // 화면에서도 거르지만(safeHttpUrl) 조작된 파일의 javascript: 링크는 저장부터 안 함
        link: safeHttpUrl(p.link),
        notes: p.notes ?? null,
        googlePlaceId: p.googlePlaceId ?? null,
      },
    });
    placeId.set(p.id, np.id);
  }
  // Day 는 여행 기간(시작~종료)대로 새로 만들고 파일의 Day 를 날짜로 붙임 — 손으로 고친 파일이라도
  // 기간과 Day 수가 어긋나지 않게 (기간 밖 Day 의 일정은 버림)
  const byDate = new Map(t.days.map((x) => [x.date.slice(0, 10), x]));
  const count = Math.min(
    365,
    dayCountInclusive(t.startDate.slice(0, 10), t.endDate.slice(0, 10)),
  );
  for (let i = 0; i < count; i++) {
    const date = new Date(d(t.startDate).getTime() + i * 86_400_000);
    const day = byDate.get(date.toISOString().slice(0, 10));
    const nd = await tx.day.create({
      data: { tripId: trip.id, order: i, date, title: day?.title || null, notes: day?.notes ?? null },
    });
    if (!day) continue;
    const items = day.items.filter((it) => placeId.has(it.placeId));
    if (items.length) {
      await tx.dayItem.createMany({
        data: items.map((it, j) => ({
          dayId: nd.id,
          placeId: placeId.get(it.placeId)!,
          order: j,
          startTime: it.startTime ?? null,
          durationMin: it.durationMin ?? null,
          memo: it.memo ?? null,
          visitedAt: dt(it.visitedAt),
          rating: it.rating ?? null,
        })),
      });
    }
  }
  if (t.checklists.length)
    await tx.checklistItem.createMany({
      data: t.checklists.map((c, i) => ({
        tripId: trip.id,
        text: c.text,
        category: c.category ?? null,
        done: c.done,
        order: c.order ?? i,
      })),
    });
  const bookings = t.bookings.filter((b) => dt(b.startAt));
  if (bookings.length)
    await tx.booking.createMany({
      data: bookings.map((b) => ({
        tripId: trip.id,
        kind: b.kind,
        title: b.title,
        startAt: dt(b.startAt)!,
        endAt: dt(b.endAt),
        localTime: b.localTime ?? false,
        location: b.location ?? null,
        code: b.code ?? null,
        notes: b.notes ?? null,
      })),
    });
  if (t.expenses.length)
    await tx.expense.createMany({
      data: t.expenses.map((e) => ({
        tripId: trip.id,
        amount: e.amount,
        currency: e.currency.toUpperCase(),
        category: expenseCat(e.category),
        memo: e.memo ?? null,
        cash: e.cash ?? false,
        spentOn: d(e.spentOn),
      })),
    });
  return trip.id;
}
