"use client";

import { useQueries } from "@tanstack/react-query";
import { weatherRegions } from "@/lib/weather-regions";
import type { DayWeather } from "@/lib/weather";

type Pt = { lat: number | null; lng: number | null };

// 여행 전체 기간 예보. 도쿄 2주 + 교토 2주처럼 지역이 나뉘면 날마다 그날 장소 쪽 날씨 (weatherRegions).
// PlanView·Today 카드들이 같은 queryKey 를 써서 지역마다 요청은 1번.
export function useTripWeather(trip: {
  places: (Pt & { id: number })[];
  days: { date: string; items: { placeId: number }[] }[];
  /** 좌표 있는 장소가 없을 때 대표 도시 (weatherRegions) */
  timezone?: string;
}): Record<string, DayWeather> {
  const regions = weatherRegions(trip);
  const results = useQueries({
    queries: regions.map((r) => ({
      queryKey: ["weather", r.lat, r.lng, r.dates[0], r.dates[r.dates.length - 1]],
      staleTime: 60 * 60 * 1000,
      gcTime: 6 * 60 * 60 * 1000,
      retry: false,
      queryFn: async () => {
        const res = await fetch(`/api/weather?lat=${r.lat}&lng=${r.lng}&start=${r.dates[0]}&end=${r.dates[r.dates.length - 1]}`);
        if (!res.ok) return {} as Record<string, DayWeather>;
        return ((await res.json()) as { days: Record<string, DayWeather> }).days;
      },
    })),
  });
  const out: Record<string, DayWeather> = {};
  regions.forEach((r, i) => {
    const data = results[i]?.data;
    if (data) for (const d of r.dates) if (data[d]) out[d] = data[d];
  });
  return out;
}
