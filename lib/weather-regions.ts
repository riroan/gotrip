// 날씨 지역 나누기 — 여행 장소 전체의 중심 하나로 예보하면 도쿄 2주 + 교토 2주 여행에서
// 위도·경도 중앙값이 따로 뽑혀 엉뚱한 중간 지점 날씨가 나옴. 날마다 그날 장소의 중심을 잡고
// (장소 없는 날은 앞날 — 한 달 살기의 빈 날은 보통 숙소 근처), 80km 안쪽 날끼리 한 지역으로 묶음.
// ponytail: 지역 수 제한 없음 (지역마다 요청 1번 — 여행에서 5곳 넘는 일은 드묾).
import { perTrip } from "@/lib/trip-cache";
import { haversineKm } from "./geo";
import { stayHomeOn } from "./day-hops";

type Pt = { lat: number | null; lng: number | null };
export type WeatherRegion = { lat: number; lng: number; dates: string[] };

const REGION_KM = 80;
const r1 = (n: number) => Math.round(n * 10) / 10;

function medoid(points: Pt[]): { lat: number; lng: number } | null {
  const ok = points.filter((p): p is { lat: number; lng: number } => p.lat != null && p.lng != null);
  if (ok.length === 0) return null;
  // 좌표 하나를 고름 (위도·경도를 따로 고르면 두 도시 사이 엉뚱한 곳이 됨) — 다른 곳들과 거리 합이 가장 작은 장소
  let best = ok[0];
  let bestSum = Infinity;
  for (const a of ok) {
    const sum = ok.reduce((acc, b) => acc + (haversineKm(a, b) ?? 0), 0);
    if (sum < bestSum) [best, bestSum] = [a, sum];
  }
  return best;
}

// 좌표 있는 장소가 아직 없을 때 (숙소만 정한 한 달 살기 초반) — 시간대의 대표 도시 날씨라도
const TZ_CITY: Record<string, { lat: number; lng: number }> = {
  "Asia/Tokyo": { lat: 35.7, lng: 139.7 },
  "Asia/Seoul": { lat: 37.6, lng: 127 },
  "Asia/Taipei": { lat: 25, lng: 121.5 },
  "Asia/Bangkok": { lat: 13.8, lng: 100.5 },
  "Asia/Ho_Chi_Minh": { lat: 10.8, lng: 106.7 },
};

type RegionTrip = {
  places: (Pt & { id: number; name?: string; category?: string | null })[];
  days: { date: string; items: { placeId: number }[] }[];
  timezone?: string;
  bookings?: Parameters<typeof stayHomeOn>[0]["bookings"];
};

const found = perTrip<string, WeatherRegion[]>();

export function weatherRegions(trip: RegionTrip): WeatherRegion[] {
  return found(trip, trip.timezone ?? "", () => findRegions(trip));
}

function findRegions(trip: RegionTrip): WeatherRegion[] {
  const byId = new Map(trip.places.map((p) => [p.id, p]));
  const centers = trip.days.map((d) => medoid(d.items.map((it) => byId.get(it.placeId) ?? { lat: null, lng: null })));
  const fallback = centers.find((c) => c) ?? medoid(trip.places) ?? (trip.timezone ? TZ_CITY[trip.timezone] : undefined);
  if (!fallback) return [];
  const regions: WeatherRegion[] = [];
  let prev = fallback;
  trip.days.forEach((d, i) => {
    const date = d.date.slice(0, 10);
    // 빈 날은 그날 밤 묵는 숙소 — 앞날만 따르면 먼 당일치기(히로시마) 다음의 빈 날들이 계속 히로시마 날씨였음
    const home = trip.bookings && stayHomeOn({ ...trip, bookings: trip.bookings } as Parameters<typeof stayHomeOn>[0], date);
    const c = centers[i] ?? (home ? { lat: home.lat!, lng: home.lng! } : prev);
    prev = c;
    const near = regions.find((r) => (haversineKm(r, c) ?? Infinity) <= REGION_KM);
    if (near) near.dates.push(date);
    else regions.push({ lat: r1(c.lat), lng: r1(c.lng), dates: [date] });
  });
  return regions;
}

/** 그날(YYYY-MM-DD) 있는 지역의 중심 */
export function regionOn(trip: Parameters<typeof weatherRegions>[0], date: string): WeatherRegion | undefined {
  return weatherRegions(trip).find((r) => r.dates.includes(date));
}

/** origin 에서 km 안쪽 가장 가까운 것 (숙소 고르기 — 교토 구간엔 교토 숙소) */
export function nearestWithin<T extends Pt>(origin: Pt | undefined | null, items: T[], km: number): T | undefined {
  if (!origin) return undefined;
  let best: T | undefined;
  let bestKm = km;
  for (const it of items) {
    const d = haversineKm(origin, it);
    if (d != null && d <= bestKm) [best, bestKm] = [it, d];
  }
  return best;
}

/** 그날 전날과 다른 지역(80km+)으로 옮겨 가는지 — 도쿄→교토 이동일·먼 당일치기 */
export function regionChangesOn(trip: Parameters<typeof weatherRegions>[0], date: string): boolean {
  const i = trip.days.findIndex((d) => d.date.slice(0, 10) === date);
  if (i <= 0) return false;
  const regions = weatherRegions(trip);
  const of = (iso: string) => regions.findIndex((r) => r.dates.includes(iso));
  return of(date) !== of(trip.days[i - 1].date.slice(0, 10));
}
