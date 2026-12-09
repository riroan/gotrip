import { notFound } from "next/navigation";
import { getTripById } from "../actions";
import { TripDetailClient } from "./trip-detail";
import { serializeTrip } from "@/lib/serialize-trip";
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

  const serialized = serializeTrip(trip);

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
