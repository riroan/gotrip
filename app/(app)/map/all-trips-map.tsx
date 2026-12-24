"use client";

// 모든 여행을 한 지도에 — 여행별 색 점 + Day 동선. 위 칩으로 한 여행만 골라 보기.
import { UpLink } from "@/lib/up-link";
import { APIProvider, AdvancedMarker, Map as GMap, useMap } from "@vis.gl/react-google-maps";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLightTheme } from "@/components/theme-picker";
import { EmptyState, chipClass } from "@/components/ui";
import { TRIP_COLOR_PRESETS } from "@/lib/brand-colors";
import { formatDayMarker } from "@/lib/trip-helpers";
import { ArrowLeft, MapPinOff } from "lucide-react";
import { MapGuard } from "@/components/map-error-boundary";

type Trip = {
  id: number;
  title: string;
  startDate: string;
  endDate: string;
  color: string | null;
  places: Array<{ id: number; label: string; lat: number; lng: number }>;
  /** Day 별 placeId 순서 */
  routes: number[][];
};
type Colored = Trip & { color: string };
type Picked = { tripId: number; placeId: number };

export function AllTripsMap({ trips }: { trips: Trip[] }) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const light = useLightTheme();
  const [tripId, setTripId] = useState<number | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  // 색을 안 고른 여행은 순서대로 돌려 씀
  const colored = useMemo<Colored[]>(
    () => trips.filter((t) => t.places.length > 0).map((t, i) => ({ ...t, color: t.color ?? TRIP_COLOR_PRESETS[i % TRIP_COLOR_PRESETS.length] })),
    [trips],
  );
  const shown = useMemo(() => (tripId == null ? colored : colored.filter((t) => t.id === tripId)), [colored, tripId]);
  const pickedTrip = picked ? colored.find((t) => t.id === picked.tripId) : undefined;
  const pickedPlace = pickedTrip?.places.find((p) => p.id === picked?.placeId);

  if (!apiKey || colored.length === 0) {
    return (
      <EmptyState
        icon={<MapPinOff aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
        title={apiKey ? "지도에 찍을 장소가 아직 없어" : "지도 API 키가 없어"}
        description={apiKey ? "여행에 장소를 담으면 여기 한 지도에 모여." : "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY 를 채워 줘."}
        action={
          <Link href="/" className="text-body-s font-semibold text-[var(--color-cyan)]">
            내 여행으로
          </Link>
        }
      />
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="ko" region="KR">
      <div className="relative flex-1 min-h-[420px]">
        <div className="absolute inset-0">
        <MapGuard>
        <GMap
          key={light ? "light" : "dark"}
          mapId="gotrip-dark"
          defaultCenter={{ lat: 36.5, lng: 133 }}
          defaultZoom={5}
          gestureHandling="greedy"
          disableDefaultUI
          colorScheme={light ? "LIGHT" : "DARK"}
          onClick={() => setPicked(null)}
          className="dark-map absolute inset-0"
        >
          <Pins trips={shown} picked={picked} onPick={setPicked} />
        </GMap>
        </MapGuard>
        </div>

        {/* 여행 칩 — 전체 / 한 여행만 */}
        <div className="absolute top-3 inset-x-0 px-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          <UpLink href="/" className={chipClass(false, "shrink-0 backdrop-blur inline-flex items-center gap-1")} aria-label="내 여행으로 돌아가기">
            <ArrowLeft aria-hidden className="w-3.5 h-3.5" />
            목록
          </UpLink>
          <button type="button" onClick={() => setTripId(null)} aria-pressed={tripId == null} className={chipClass(tripId == null, "shrink-0 backdrop-blur")}>
            전체 {colored.length}
          </button>
          {colored.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTripId(tripId === t.id ? null : t.id);
                setPicked(null);
              }}
              aria-pressed={tripId === t.id}
              className={chipClass(tripId === t.id, "shrink-0 backdrop-blur inline-flex items-center gap-1.5")}
            >
              <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: t.color }} />
              {t.title}
              <span className="tabular-nums opacity-60">{t.places.length}</span>
            </button>
          ))}
        </div>

        {pickedTrip && pickedPlace && (
          <div
            className="absolute inset-x-3 bottom-[max(env(safe-area-inset-bottom),12px)] md:max-w-sm md:mx-auto rounded-[var(--radius-lg)] border border-[var(--color-line-2)] bg-[var(--color-surface)] p-3.5 flex items-center gap-3"
            style={{ boxShadow: "var(--shadow-2)" }}
          >
            <span aria-hidden className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: pickedTrip.color }} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold truncate">{pickedPlace.label}</div>
              <div className="text-caption text-[var(--color-text-3)] truncate tabular-nums">
                {pickedTrip.title} · {formatDayMarker(pickedTrip.startDate)} – {formatDayMarker(pickedTrip.endDate)}
              </div>
            </div>
            <Link href={`/trips/${pickedTrip.id}?tab=plan`} prefetch className="pressable tap-target shrink-0 text-caption font-semibold text-[var(--color-cyan)]">
              여행 열기
            </Link>
          </div>
        )}
      </div>
    </APIProvider>
  );
}

function Pins({ trips, picked, onPick }: { trips: Colored[]; picked: Picked | null; onPick: (v: Picked) => void }) {
  const map = useMap();

  // 보이는 여행이 바뀌면 그 범위로
  // 뒤에서 새로 받아도 장소가 그대로면 다시 맞추지 않음 — 확대해 보던 자리가 풀리지 않게
  const spots = JSON.stringify(trips.flatMap((t) => t.places.map((p) => ({ lat: p.lat, lng: p.lng }))));
  useEffect(() => {
    if (!map) return;
    const bounds = new google.maps.LatLngBounds();
    for (const p of JSON.parse(spots) as { lat: number; lng: number }[]) bounds.extend(p);
    if (bounds.isEmpty()) return;
    map.fitBounds(bounds, { top: 70, bottom: 50, left: 40, right: 40 });
    // 장소가 한 곳뿐이면 fitBounds 가 끝까지 당김
    const once = google.maps.event.addListenerOnce(map, "idle", () => {
      if ((map.getZoom() ?? 0) > 15) map.setZoom(15);
    });
    return () => once.remove();
  }, [map, spots]);

  // Day 동선 — 여행 색 가는 선
  useEffect(() => {
    if (!map) return;
    const lines: google.maps.Polyline[] = [];
    for (const t of trips) {
      const pos = new Map(t.places.map((p) => [p.id, p]));
      for (const route of t.routes) {
        const path = route.flatMap((id) => {
          const p = pos.get(id);
          return p ? [{ lat: p.lat, lng: p.lng }] : [];
        });
        if (path.length < 2) continue;
        const line = new google.maps.Polyline({ path, geodesic: true, strokeColor: t.color, strokeOpacity: 0.55, strokeWeight: 2 });
        line.setMap(map);
        lines.push(line);
      }
    }
    return () => {
      for (const l of lines) l.setMap(null);
    };
  }, [map, trips]);

  return (
    <>
      {trips.flatMap((t) =>
        t.places.map((p) => {
          const active = picked?.tripId === t.id && picked.placeId === p.id;
          return (
            <AdvancedMarker
              key={`${t.id}-${p.id}`}
              position={p}
              title={`${p.label} — ${t.title}`}
              zIndex={active ? 10 : undefined}
              onClick={() => onPick({ tripId: t.id, placeId: p.id })}
            >
              {/* 탭 영역은 넉넉히, 보이는 점은 작게 — 여러 여행이 겹쳐도 덜 가림 */}
              <span className="flex items-center justify-center w-7 h-7 translate-y-1/2">
                <span
                  className="rounded-full border-2 transition-transform"
                  style={{
                    width: 14,
                    height: 14,
                    background: t.color,
                    borderColor: active ? "#ffffff" : "#0a111e",
                    transform: active ? "scale(1.5)" : undefined,
                  }}
                />
              </span>
            </AdvancedMarker>
          );
        }),
      )}
    </>
  );
}
