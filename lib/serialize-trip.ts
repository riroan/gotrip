// Prisma Trip(+관계) → 클라이언트용 TripDetail (Date → ISO 문자열).
// 서버 페이지(trips/[id]/page.tsx)와 GET /api/trips/[id] 가 같은 모양을 내도록 한곳에서.
import type {
  Trip,
  Day,
  DayItem,
  Place,
  ChecklistItem,
  Booking,
  Expense,
  Prisma,
} from "@/lib/generated/prisma/client";
import { stayOptionsSchema, type StayOption } from "@/lib/schemas/stay-option";
import { parsePlan } from "@/lib/budget-plan";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

// 상세 화면이 쓰는 관계 + 정렬 — 페이지(getTripById)와 API 가 같은 순서로 받도록.
export const TRIP_DETAIL_INCLUDE = {
  days: {
    orderBy: { order: "asc" },
    include: { items: { orderBy: { order: "asc" } } },
  },
  places: { orderBy: { createdAt: "desc" } },
  checklists: { orderBy: [{ order: "asc" }, { id: "asc" }] },
  bookings: { orderBy: { startAt: "asc" } },
  expenses: { orderBy: [{ spentOn: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.TripInclude;

export type TripWithRelations = Trip & {
  days: (Day & { items: DayItem[] })[];
  places: Place[];
  checklists: ChecklistItem[];
  bookings: Booking[];
  expenses: Expense[];
};

export function serializeBooking(b: Booking): TripDetail["bookings"][number] {
  return {
    id: b.id,
    kind: b.kind,
    title: b.title,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt ? b.endAt.toISOString() : null,
    localTime: b.localTime,
    location: b.location,
    code: b.code,
    notes: b.notes,
  };
}

export function serializeTrip(trip: TripWithRelations): TripDetail {
  return {
    id: trip.id,
    title: trip.title,
    startDate: trip.startDate.toISOString(),
    endDate: trip.endDate.toISOString(),
    timezone: trip.timezone,
    coverColor: trip.coverColor,
    shareToken: trip.shareToken,
    budgetAmount: trip.budgetAmount,
    budgetCurrency: trip.budgetCurrency,
    budgetPlan: parsePlan(trip.budgetPlan),
    stayOptions: parseStayOptions(trip.stayOptions),
    walletCashIn: trip.walletCashIn,
    notes: trip.notes,
    days: trip.days.map((d) => ({
      id: d.id,
      date: d.date.toISOString(),
      order: d.order,
      title: d.title,
      notes: d.notes,
      items: d.items.map((it) => ({
        id: it.id,
        placeId: it.placeId,
        order: it.order,
        startTime: it.startTime,
        durationMin: it.durationMin,
        memo: it.memo,
        visitedAt: it.visitedAt ? it.visitedAt.toISOString() : null,
        rating: it.rating,
      })),
    })),
    places: trip.places.map((p) => ({
      id: p.id,
      name: p.name,
      alias: p.alias,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      category: p.category,
      link: p.link,
      notes: p.notes,
      googlePlaceId: p.googlePlaceId,
    })),
    checklists: trip.checklists.map((c) => ({
      id: c.id,
      text: c.text,
      category: c.category,
      done: c.done,
      order: c.order,
    })),
    bookings: trip.bookings.map(serializeBooking),
    expenses: trip.expenses.map((e) => ({
      id: e.id,
      amount: e.amount,
      currency: e.currency,
      category: e.category,
      memo: e.memo,
      cash: e.cash,
      spentOn: e.spentOn.toISOString(),
    })),
  };
}

function parseStayOptions(raw: string | null): StayOption[] {
  if (!raw) return [];
  try {
    return stayOptionsSchema.safeParse(JSON.parse(raw)).data ?? [];
  } catch {
    return [];
  }
}
