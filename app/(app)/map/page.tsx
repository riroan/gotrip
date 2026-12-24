import { prisma } from "@/lib/db";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { RefreshOnNewDay } from "@/components/refresh-on-new-day";
import { AllTripsMap } from "./all-trips-map";

// 내 모든 여행의 장소·동선을 한 지도에 — 여행별 색.
export default async function AllTripsMapPage() {
  const userId = await requireUserIdOrLogin();
  const trips = await prisma.trip.findMany({
    where: { userId },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      coverColor: true,
      places: {
        where: { lat: { not: null }, lng: { not: null } },
        select: { id: true, name: true, alias: true, lat: true, lng: true },
      },
      days: {
        orderBy: { date: "asc" },
        select: { items: { orderBy: { order: "asc" }, select: { placeId: true } } },
      },
    },
  });
  return (
    <>
      <RefreshOnNewDay renderedAt={serverNow()} />
      <AllTripsMap
        trips={trips.map((t) => ({
          id: t.id,
          title: t.title,
          startDate: t.startDate.toISOString(),
          endDate: t.endDate.toISOString(),
          color: t.coverColor,
          places: t.places.map((p) => ({ id: p.id, label: p.alias?.trim() || p.name, lat: p.lat!, lng: p.lng! })),
          routes: t.days.map((d) => d.items.map((it) => it.placeId)),
        }))}
      />
    </>
  );
}

function serverNow() {
  return Date.now();
}
