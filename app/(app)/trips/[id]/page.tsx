import { notFound } from "next/navigation";
import { getTripById } from "../actions";
import { TripDetailClient } from "./trip-detail";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { todayDayIndex, parseTripTab } from "@/lib/trip-helpers";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string; tab?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tripId = Number.parseInt(id, 10);
  if (!Number.isFinite(tripId)) notFound();

  const trip = await getTripById(tripId);
  if (!trip) notFound();

  const serialized: TripDetail = {
    id: trip.id,
    title: trip.title,
    startDate: trip.startDate.toISOString(),
    endDate: trip.endDate.toISOString(),
    timezone: trip.timezone,
    coverColor: trip.coverColor,
    notes: trip.notes,
    days: trip.days.map((d) => ({
      id: d.id,
      date: d.date.toISOString(),
      order: d.order,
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
    bookings: trip.bookings.map((b) => ({
      id: b.id,
      kind: b.kind,
      title: b.title,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt ? b.endAt.toISOString() : null,
      localTime: b.localTime,
      location: b.location,
      code: b.code,
      notes: b.notes,
    })),
    expenses: trip.expenses.map((e) => ({
      id: e.id,
      amount: e.amount,
      currency: e.currency,
      category: e.category,
      memo: e.memo,
      spentOn: e.spentOn.toISOString(),
    })),
  };

  const flash = sp.created === "1" ? "created" : sp.updated === "1" ? "updated" : null;

  // 시작 탭: URL ?tab= (탭 전환 시 replaceState 로 기록) > 여행 기간이면 Today > Plan.
  // TripIt·Wanderlog 처럼 여행 중에는 앱을 열자마자 "오늘" 이 보이게.
  const initialTab =
    parseTripTab(sp.tab) ??
    (todayDayIndex(serialized.days, serialized.timezone) >= 0 ? "today" : "plan");

  return (
    <TripDetailClient initial={serialized} flash={flash} initialTab={initialTab} />
  );
}
