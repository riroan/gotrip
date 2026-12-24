// 발자취 — 여행이 끝난 뒤 돌아보는 Day 별 동선. '다녀옴' 체크가 하나라도 있으면 다녀온 곳만,
// 체크를 안 쓴 여행이면 계획한 곳 전부.
import { haversineKm } from "./geo";

type Trip = {
  days: Array<{ date: string; items: Array<{ placeId: number; visitedAt: string | null; rating: number | null }> }>;
  places: Array<{ id: number; name: string; alias?: string | null; lat: number | null; lng: number | null }>;
};

export type FootprintDay = {
  dayIdx: number;
  date: string;
  stops: Array<{ placeId: number; label: string; rating: number | null }>;
  /** 그 날 들른 곳 사이 직선거리 합 */
  km: number;
};

export function footprint(trip: Trip): { visitedOnly: boolean; days: FootprintDay[]; km: number; places: number } {
  const byId = new Map(trip.places.map((p) => [p.id, p]));
  const visitedOnly = trip.days.some((d) => d.items.some((it) => it.visitedAt));
  const seen = new Set<number>();
  const days = trip.days.flatMap((d, dayIdx) => {
    const items = d.items.filter((it) => (!visitedOnly || it.visitedAt) && byId.has(it.placeId));
    if (items.length === 0) return [];
    let km = 0;
    // 위치를 모르는 곳은 건너뛰고 앞뒤를 바로 이음
    let prev: Trip["places"][number] | null = null;
    for (const it of items) {
      seen.add(it.placeId);
      const p = byId.get(it.placeId)!;
      if (p.lat == null || p.lng == null) continue;
      if (prev) km += haversineKm(prev, p) ?? 0;
      prev = p;
    }
    const stops = items.map((it) => {
      const p = byId.get(it.placeId)!;
      return { placeId: it.placeId, label: p.alias?.trim() || p.name, rating: it.rating };
    });
    return [{ dayIdx, date: d.date, stops, km }];
  });
  return { visitedOnly, days, km: days.reduce((a, d) => a + d.km, 0), places: seen.size };
}
