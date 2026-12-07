// 좌표 기반 거리 계산 — API 호출 없이 즉시 (비용 0).
// 실제 이동 시간(대중교통·도로)은 Directions API 단계(TODOS P3)에서. 여기선 직선거리 기반 추정.

type LatLng = { lat: number | null; lng: number | null };

const EARTH_KM = 6371;

export function haversineKm(a: LatLng, b: LatLng): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// 도보 추정: 실제 길은 직선보다 ~25% 길고, 보행 속도 4.8km/h.
const DETOUR = 1.25;
const WALK_KMH = 4.8;
// 이 이상은 보통 걷지 않음 → 도보 시간 대신 거리만.
const WALK_MAX_KM = 2.5;

export function formatKm(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)}m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)}km`;
}

export function walkMinutes(km: number): number | null {
  if (km > WALK_MAX_KM) return null;
  return Math.max(1, Math.round(((km * DETOUR) / WALK_KMH) * 60));
}
