import { notFound } from "next/navigation";
import { getTripById } from "../actions";
import { TripDetailClient } from "./trip-detail";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string }>;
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
      location: b.location,
      code: b.code,
      notes: b.notes,
    })),
  };

  const flash = sp.created === "1" ? "created" : sp.updated === "1" ? "updated" : null;

  return <TripDetailClient initial={serialized} flash={flash} />;
}
