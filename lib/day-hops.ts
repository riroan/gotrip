// 전체 지도에서 날과 날 사이를 잇는 점선 — 실제로 움직인 길만.
// 밤엔 숙소에서 자므로, 다음 날의 출발점은 "앞 날 마지막 장소"가 아니라 "전날 묵은 숙소".
// (후쿠오카 숙박 중 히로시마 당일치기 → 다음 날 오카야마: 히로시마→오카야마가 아니라 후쿠오카 숙소→오카야마)
import { bookingIsoToInput } from "@/lib/booking-time";
import { haversineKm } from "@/lib/geo";
import { perTrip } from "@/lib/trip-cache";
import { nearCity } from "@/lib/sakura";
import { regionChangesOn, regionOn } from "@/lib/weather-regions";

type Pt = { lat: number; lng: number };
type Move = { label: string; from?: Pt; to?: Pt };
type Trip = {
  timezone?: string;
  days: Array<{ date: string; items: Array<{ placeId: number }> }>;
  bookings: Array<{ kind: string; title: string; startAt: string; endAt: string | null; localTime: boolean }>;
  places: Array<{ id: number; name: string; category: string | null; lat: number | null; lng: number | null }>;
};

const homes = perTrip<string, Trip["places"][number] | undefined>();
const moves = perTrip<string, Move | null>();

/** iso(YYYY-MM-DD) 밤에 묵는 숙소 장소 — 그 밤을 덮는 숙소 예약과 이름이 같은 숙소, 없으면 체크인 날 일정에 넣은 숙소 */
export function stayHomeOn<T extends Trip>(trip: T, iso: string): T["places"][number] | undefined {
  return homes(trip, iso, () => findStayHome(trip, iso)) as T["places"][number] | undefined;
}

function findStayHome(trip: Trip, iso: string): Trip["places"][number] | undefined {
  const d10 = (v: string, local: boolean) => bookingIsoToInput(v, local).slice(0, 10);
  const b = trip.bookings.find((b) => b.kind === "stay" && b.endAt && d10(b.startAt, b.localTime) <= iso && iso < d10(b.endAt, b.localTime));
  if (!b) return undefined;
  const stays = trip.places.filter((p) => p.category === "stay" && p.lat != null && p.lng != null);
  const inDay = trip.days.find((d) => d.date.slice(0, 10) === d10(b.startAt, b.localTime));
  // 이름이 꼭 같지 않아도 — 예약은 "사쿠라 호텔 하카타", 검색해 넣은 장소는 "사쿠라 호텔 하카타 (Sakura Hotel Hakata)"
  const like = (p: { name: string }) => b.title.length >= 2 && p.name.length >= 2 && (p.name.includes(b.title) || b.title.includes(p.name));
  return (
    stays.find((p) => p.name === b.title) ??
    stays.find((p) => inDay?.items.some((it) => it.placeId === p.id)) ??
    stays.find(like)
  );
}

/**
 * 그날 밤 숙소에서 maxKm 안이면 true (숙소를 모르는 날은 true).
 * 휴무·비라서 "Day N 으로 미루기"·"맑은 날" 추천이 이미 다른 도시로 옮긴 날을 고르지 않게.
 */
export function withinReach(trip: Trip, p: { lat: number | null; lng: number | null }, iso: string, maxKm = 80): boolean {
  const h = stayHomeOn(trip, iso);
  return !h || (haversineKm(h, p) ?? 0) < maxKm;
}

/**
 * days: 여행의 날 순서대로. pins = 그날 지도에 보이는 핀(순서대로), homeBefore = 전날 밤 숙소, home = 그날 밤 숙소.
 * 돌려주는 선: [출발, 도착]. minKm 보다 가까우면(같은 도시) 안 그림.
 *  - 그날 첫 핀으로: 전날 밤 숙소에서 (숙소를 모르면 앞 날 마지막 핀에서)
 *  - 그날 마지막 핀에서 그날 밤 숙소로 (당일치기에서 돌아오는 길)
 */
export function dayHops(days: Array<{ pins: Pt[]; homeBefore?: Pt | null; home?: Pt | null }>, minKm = 30): Array<[Pt, Pt]> {
  const out: Array<[Pt, Pt]> = [];
  const far = (a: Pt, b: Pt) => (haversineKm(a, b) ?? 0) >= minKm;
  let last: Pt | null = null;
  for (const d of days) {
    if (d.pins.length === 0) continue;
    const first = d.pins[0];
    const end = d.pins[d.pins.length - 1];
    const from = d.homeBefore ?? last;
    if (from && far(from, first)) out.push([from, first]);
    if (d.home && far(end, d.home)) out.push([end, d.home]);
    last = end;
  }
  return out;
}

/**
 * 그날(YYYY-MM-DD) 다른 도시로 가는지 — "오카야마로 이동" / "히로시마 당일치기" / 아니면 null.
 * 숙소를 알면 숙소 기준: 어젯밤 숙소와 오늘 밤 숙소가 다르면(30km+) 이동, 같은데 그날 장소가 숙소에서 멀면(80km+) 당일치기.
 * (장소 중심으로만 보면 '아침에 후쿠오카 구경하고 오카야마로 가는 날'이 "후쿠오카로 이동", 다음 날이 "오카야마로 이동"으로 하루 밀렸음)
 * 숙소를 모르는 날은 그날 장소의 지역이 전날과 달라졌는지로.
 */
export function moveOn(trip: Trip, iso: string): string | null {
  return moveInfo(trip, iso)?.label ?? null;
}

/** moveOn 의 라벨 + 어디서 어디로 (숙소 기준일 때만 — 교통 경로 검색 링크용) */
export function moveInfo(trip: Trip, iso: string): Move | null {
  return moves(trip, iso, () => findMove(trip, iso));
}

function findMove(trip: Trip, iso: string): Move | null {
  const i = trip.days.findIndex((d) => d.date.slice(0, 10) === iso);
  if (i <= 0) return null;
  const to = (pt: { lat: number | null; lng: number | null } | null | undefined) => {
    const c = pt && pt.lat != null && pt.lng != null ? nearCity({ lat: pt.lat, lng: pt.lng }) : null;
    return c ? `${c}로 이동` : "다른 지역으로 이동";
  };
  const prev = stayHomeOn(trip, trip.days[i - 1].date.slice(0, 10));
  const home = stayHomeOn(trip, iso);
  if (prev && home) {
    const pt = (p: { lat: number | null; lng: number | null }) => ({ lat: p.lat!, lng: p.lng! });
    if (prev.id !== home.id && (haversineKm(prev, home) ?? 0) >= 30) return { label: to(home), from: pt(prev), to: pt(home) };
    const byId = new Map(trip.places.map((p) => [p.id, p]));
    let far: Trip["places"][number] | null = null;
    let farKm = 80;
    for (const it of trip.days[i].items) {
      const p = byId.get(it.placeId);
      const km = p ? haversineKm(home, p) : null;
      if (p && km != null && km >= farKm) [far, farKm] = [p, km];
    }
    if (!far) return null;
    const c = nearCity({ lat: far.lat!, lng: far.lng! });
    return { label: c ? `${c} 당일치기` : "먼 곳 당일치기", from: pt(home), to: pt(far) };
  }
  return regionChangesOn(trip, iso) ? { label: to(regionOn(trip, iso)) } : null;
}
