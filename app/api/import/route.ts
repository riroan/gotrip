import { NextResponse } from "next/server";
import { withUser, errorResponse } from "@/lib/api";
import { prisma } from "@/lib/db";
import { rateLimitHit, rateLimitStatus } from "@/lib/rate-limit";
import { backupSchema, type BackupTrip } from "@/lib/schemas/backup";

// POST /api/import — 백업 파일(/api/export)로 여행 되살리기. 기존 여행은 절대 덮어쓰지 않고 항상 새 여행으로.
// 같은 제목·시작일 여행이 이미 있으면 제목에 '(복원)'. 파일은 5MB까지, 사용자당 10분에 5번.
const MAX_BYTES = 5 * 1024 * 1024;

export const POST = withUser(async (req, userId) => {
  const key = `import:${userId}`;
  if (rateLimitStatus(key, 5).limited) return errorResponse(429, "rate_limited");
  rateLimitHit(key, 10 * 60 * 1000);

  const text = await req.text();
  if (text.length > MAX_BYTES) return errorResponse(413, "too_large");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return errorResponse(400, "not_json");
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) return errorResponse(400, "not_backup");

  const existing = await prisma.trip.findMany({ where: { userId }, select: { title: true, startDate: true } });
  const taken = new Set(existing.map((t) => `${t.title}|${t.startDate.toISOString().slice(0, 10)}`));

  const created: number[] = [];
  for (const t of parsed.data.trips) {
    const title = taken.has(`${t.title}|${t.startDate.slice(0, 10)}`) ? `${t.title} (복원)`.slice(0, 100) : t.title;
    created.push(await restoreTrip(userId, { ...t, title }));
  }
  return NextResponse.json({ restored: created.length, ids: created }, { status: 201 });
});

const d = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);
const dt = (s: string | null | undefined) => {
  if (!s) return null;
  const v = new Date(s);
  return Number.isNaN(v.getTime()) ? null : v;
};

async function restoreTrip(userId: number, t: BackupTrip): Promise<number> {
  return prisma.$transaction(
    async (tx) => {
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
          walletCashIn: t.walletCashIn ?? null,
          notes: t.notes ?? null,
        },
      });
      // 장소: 파일 속 id → 새 id
      const placeId = new Map<number, number>();
      for (const p of t.places) {
        const np = await tx.place.create({
          data: {
            tripId: trip.id,
            name: p.name,
            alias: p.alias || null,
            address: p.address ?? null,
            lat: p.lat ?? null,
            lng: p.lng ?? null,
            category: p.category ?? null,
            link: p.link ?? null,
            notes: p.notes ?? null,
            googlePlaceId: p.googlePlaceId ?? null,
          },
        });
        placeId.set(p.id, np.id);
      }
      // Day 순서는 파일 배열 순서로 다시 매김 (중복·빈 번호가 있어도 안전)
      const days = [...t.days].sort((a, b) => a.date.localeCompare(b.date));
      for (const [i, day] of days.entries()) {
        const nd = await tx.day.create({ data: { tripId: trip.id, order: i, date: d(day.date), notes: day.notes ?? null } });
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
          data: t.checklists.map((c, i) => ({ tripId: trip.id, text: c.text, category: c.category ?? null, done: c.done, order: c.order ?? i })),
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
            category: e.category ?? null,
            memo: e.memo ?? null,
            cash: e.cash ?? false,
            spentOn: d(e.spentOn),
          })),
        });
      return trip.id;
    },
    { timeout: 60_000 },
  );
}
