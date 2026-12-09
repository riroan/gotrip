"use client";

import { useQuery } from "@tanstack/react-query";
import type { DayWeather } from "@/lib/weather";

type Pt = { lat: number | null; lng: number | null };

// 장소 좌표들의 중심 — 여행지 도시 수준 날씨면 충분. 좌표가 없으면 null (요청 안 함).
export function centerOf(points: Pt[]): { lat: number; lng: number } | null {
  const ok = points.filter((p): p is { lat: number; lng: number } => p.lat != null && p.lng != null);
  if (ok.length === 0) return null;
  // 중앙값 — 한두 곳 멀리 떨어진 장소(공항 등)에 끌려가지 않도록
  const med = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  return { lat: med(ok.map((p) => p.lat)), lng: med(ok.map((p) => p.lng)) };
}

export function useDayWeather(points: Pt[], start: string | undefined, end: string | undefined) {
  const c = centerOf(points);
  const lat = c ? Math.round(c.lat * 10) / 10 : null;
  const lng = c ? Math.round(c.lng * 10) / 10 : null;
  const { data } = useQuery({
    queryKey: ["weather", lat, lng, start, end],
    enabled: lat != null && lng != null && !!start && !!end,
    staleTime: 60 * 60 * 1000,
    gcTime: 6 * 60 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`/api/weather?lat=${lat}&lng=${lng}&start=${start}&end=${end}`);
      if (!res.ok) return {} as Record<string, DayWeather>;
      return ((await res.json()) as { days: Record<string, DayWeather> }).days;
    },
  });
  return data ?? {};
}

// 여행 전체 기간 예보 (장소 좌표 중심). PlanView·Today 카드들이 같은 queryKey 를 써서 요청은 1번.
export function useTripWeather(trip: {
  places: Pt[];
  days: { date: string }[];
}): Record<string, DayWeather> {
  return useDayWeather(
    trip.places,
    trip.days[0]?.date.slice(0, 10),
    trip.days[trip.days.length - 1]?.date.slice(0, 10),
  );
}
