"use client";

// Map 뷰. @vis.gl/react-google-maps + @googlemaps/js-api-loader.
// Day 선택별 동선 폴리라인 + 번호 핀.
// Map 이라는 이름은 globalThis.Map 과 충돌하므로 GMap 으로 alias
import { APIProvider, Map as GMap, AdvancedMarker, Pin, useMap } from "@vis.gl/react-google-maps";
import { useEffect, useMemo, useState } from "react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

type Props = { trip: TripDetail };

const DAY_ACCENTS = ["#5EEBDB", "#A78BFA", "#F5B041"];

export function MapView({ trip }: Props) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | "all">(0);

  if (!apiKey) {
    return (
      <div className="mx-4 my-6 p-6 rounded-[var(--radius-bento)] border border-dashed border-[color:var(--color-cat-food)]/40 bg-[color:var(--color-cat-food)]/5 text-sm text-[color:var(--color-cat-food)] text-center">
        NEXT_PUBLIC_GOOGLE_MAPS_API_KEY 가 비어 있음.
        <br />
        <span className="text-[11px] font-mono text-[color:var(--color-fg-muted)]">
          Cloud Console에서 키 발급 → .env 등록 → 서버 재시작
        </span>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100dvh-180px)] min-h-[420px]">
      <APIProvider apiKey={apiKey} language="ko" region="KR">
        <GMap
          mapId="gotrip-dark"
          defaultCenter={{ lat: 35.01, lng: 135.77 }}
          defaultZoom={12}
          gestureHandling="greedy"
          disableDefaultUI
          colorScheme="DARK"
          className="w-full h-full rounded-[var(--radius-bento)] overflow-hidden"
        >
          <DayPins
            trip={trip}
            selectedDayIdx={selectedDayIdx}
          />
        </GMap>
      </APIProvider>

      <DayTabs
        days={trip.days.length}
        value={selectedDayIdx}
        onChange={setSelectedDayIdx}
      />
    </div>
  );
}

function DayTabs({
  days,
  value,
  onChange,
}: {
  days: number;
  value: number | "all";
  onChange: (v: number | "all") => void;
}) {
  return (
    <div className="absolute top-3 left-3 flex gap-1 rounded-full bg-[color:var(--color-bg)]/80 backdrop-blur border border-[color:var(--color-border)] p-1">
      {Array.from({ length: days }).map((_, i) => {
        const accent = DAY_ACCENTS[i % DAY_ACCENTS.length];
        const active = value === i;
        return (
          <button
            key={i}
            onClick={() => onChange(i)}
            className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold tracking-wider transition"
            style={{
              color: active ? "var(--color-bg)" : accent,
              background: active ? accent : "transparent",
            }}
          >
            D{i + 1}
          </button>
        );
      })}
      <button
        onClick={() => onChange("all")}
        className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold tracking-wider transition"
        style={{
          color: value === "all" ? "var(--color-bg)" : "var(--color-fg-muted)",
          background: value === "all" ? "var(--color-fg-muted)" : "transparent",
        }}
      >
        ALL
      </button>
    </div>
  );
}

function DayPins({
  trip,
  selectedDayIdx,
}: {
  trip: TripDetail;
  selectedDayIdx: number | "all";
}) {
  const map = useMap();

  // 표시할 Day 인덱스 배열
  const visibleDayIdxs = useMemo(() => {
    if (selectedDayIdx === "all") return trip.days.map((_, i) => i);
    return [selectedDayIdx];
  }, [selectedDayIdx, trip.days]);

  // 표시할 (place, day, orderInDay) 트리플 계산
  const pins = useMemo(() => {
    const arr: Array<{
      key: string;
      dayIdx: number;
      order: number;
      lat: number;
      lng: number;
      color: string;
      name: string;
    }> = [];
    for (const dIdx of visibleDayIdxs) {
      const d = trip.days[dIdx];
      if (!d) continue;
      const accent = DAY_ACCENTS[dIdx % DAY_ACCENTS.length];
      d.items.forEach((it, i) => {
        const place = trip.places.find((p) => p.id === it.placeId);
        if (!place || place.lat == null || place.lng == null) return;
        arr.push({
          key: `d${dIdx}-i${it.id}`,
          dayIdx: dIdx,
          order: i,
          lat: place.lat,
          lng: place.lng,
          color: accent,
          name: place.name,
        });
      });
    }
    return arr;
  }, [visibleDayIdxs, trip]);

  // fitBounds — 핀이 있으면 가시 영역을 그 핀들로 맞춤
  useEffect(() => {
    if (!map || pins.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    for (const p of pins) bounds.extend({ lat: p.lat, lng: p.lng });
    map.fitBounds(bounds, { top: 60, bottom: 40, left: 40, right: 40 });
  }, [map, pins]);

  // Polyline 은 라이브러리에서 직접 노출 안 해서 imperative 로.
  useEffect(() => {
    if (!map) return;
    const lines: google.maps.Polyline[] = [];
    // Day 별로 하나씩
    const byDay = new Map<number, Array<{ lat: number; lng: number }>>();
    const accentByDay = new Map<number, string>();
    for (const p of pins) {
      if (!byDay.has(p.dayIdx)) byDay.set(p.dayIdx, []);
      byDay.get(p.dayIdx)!.push({ lat: p.lat, lng: p.lng });
      accentByDay.set(p.dayIdx, p.color);
    }
    for (const [dayIdx, path] of byDay) {
      if (path.length < 2) continue;
      const poly = new google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: accentByDay.get(dayIdx) ?? "#5EEBDB",
        strokeOpacity: 0.9,
        strokeWeight: 2.5,
        icons: [
          {
            icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 3 },
            offset: "0",
            repeat: "10px",
          },
        ],
      });
      poly.setMap(map);
      lines.push(poly);
    }
    return () => {
      for (const l of lines) l.setMap(null);
    };
  }, [map, pins]);

  return (
    <>
      {pins.map((p) => (
        <AdvancedMarker
          key={p.key}
          position={{ lat: p.lat, lng: p.lng }}
          title={p.name}
        >
          <Pin
            background={p.color}
            borderColor={p.color}
            glyphColor="#0b1220"
            glyph={String(p.order + 1)}
          />
        </AdvancedMarker>
      ))}
    </>
  );
}
