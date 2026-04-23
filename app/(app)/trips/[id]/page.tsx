import { notFound } from "next/navigation";
import { getTripById } from "../actions";
import { TripDetailClient } from "./trip-detail";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tripId = Number.parseInt(id, 10);
  if (!Number.isFinite(tripId)) notFound();

  const trip = await getTripById(tripId);
  if (!trip) notFound();

  // 클라이언트에서는 Date 를 ISO 문자열로 받는다 (JSON 직렬화).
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
  };

  return <TripDetailClient initial={serialized} />;
}
