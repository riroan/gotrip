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
      <div className="mx-5 mt-5 rounded-[var(--radius-xl)] border border-dashed border-[var(--color-warn)]/40 bg-[color-mix(in_oklab,var(--color-warn)_8%,transparent)] p-6">
        <div className="flex gap-3">
          <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 shrink-0 mt-0.5 text-[var(--color-warn)]" aria-hidden>
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <div>
            <div className="text-[var(--text-body-s)] font-semibold text-[var(--color-warn)] mb-1">
              지도 API 키가 없어
            </div>
            <p className="text-[var(--text-caption)] text-[var(--color-text-2)] leading-relaxed">
              Google Cloud Console 에서 Maps JS + Places API 키 발급 →
              <code className="px-1 font-mono text-[var(--color-text-3)]">.env</code>
              의 <code className="font-mono text-[var(--color-text-3)]">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> 채우고 서버 재시작.
            </p>
            <p className="text-[var(--text-micro)] text-[var(--color-text-4)] mt-2">
              Tip: HTTP referrer 제한 + 일일 quota 상한 같이 걸어둬야 실수 과금 방지.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100dvh-200px)] min-h-[440px] mx-5 my-5">
      <APIProvider apiKey={apiKey} language="ko" region="KR">
        <GMap
          mapId="gotrip-dark"
          defaultCenter={{ lat: 35.01, lng: 135.77 }}
          defaultZoom={12}
          gestureHandling="greedy"
          disableDefaultUI
          colorScheme="DARK"
          className="dark-map w-full h-full rounded-[var(--radius-xl)] overflow-hidden border border-[var(--color-line)]"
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
    <div
      className="absolute top-3 left-3 flex gap-0.5 rounded-[var(--radius-pill)] backdrop-blur border border-[var(--color-line)] p-1"
      style={{
        background: "color-mix(in oklab, var(--color-app) 72%, transparent)",
        boxShadow: "var(--shadow-2)",
      }}
    >
      {Array.from({ length: days }).map((_, i) => {
        const accent = DAY_ACCENTS[i % DAY_ACCENTS.length];
        const active = value === i;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i)}
            className="pressable px-2.5 h-6 rounded-[var(--radius-pill)] text-[var(--text-micro)] font-mono font-bold tracking-wider transition-colors"
            style={{
              color: active ? "var(--color-app)" : accent,
              background: active ? accent : "transparent",
            }}
          >
            D{i + 1}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => onChange("all")}
        className="pressable px-2.5 h-6 rounded-[var(--radius-pill)] text-[var(--text-micro)] font-mono font-bold tracking-wider transition-colors"
        style={{
          color: value === "all" ? "var(--color-app)" : "var(--color-text-3)",
          background: value === "all" ? "var(--color-text-2)" : "transparent",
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
            glyphColor="#0a111e"
            glyph={String(p.order + 1)}
          />
        </AdvancedMarker>
      ))}
    </>
  );
}
