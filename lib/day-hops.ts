// 전체 지도에서 날과 날 사이를 잇는 점선 — 실제로 움직인 길만.
// 밤엔 숙소에서 자므로, 다음 날의 출발점은 "앞 날 마지막 장소"가 아니라 "전날 묵은 숙소".
// (후쿠오카 숙박 중 히로시마 당일치기 → 다음 날 오카야마: 히로시마→오카야마가 아니라 후쿠오카 숙소→오카야마)
import { bookingIsoToInput } from "@/lib/booking-time";
import { haversineKm } from "@/lib/geo";

type Pt = { lat: number; lng: number };
type Trip = {
  days: Array<{ date: string; items: Array<{ placeId: number }> }>;
  bookings: Array<{ kind: string; title: string; startAt: string; endAt: string | null; localTime: boolean }>;
  places: Array<{ id: number; name: string; category: string | null; lat: number | null; lng: number | null }>;
};

/** iso(YYYY-MM-DD) 밤에 묵는 숙소 장소 — 그 밤을 덮는 숙소 예약과 이름이 같은 숙소, 없으면 체크인 날 일정에 넣은 숙소 */
export function stayHomeOn<T extends Trip>(trip: T, iso: string): T["places"][number] | undefined {
  const d10 = (v: string, local: boolean) => bookingIsoToInput(v, local).slice(0, 10);
  const b = trip.bookings.find((b) => b.kind === "stay" && b.endAt && d10(b.startAt, b.localTime) <= iso && iso < d10(b.endAt, b.localTime));
  if (!b) return undefined;
  const stays = trip.places.filter((p) => p.category === "stay" && p.lat != null && p.lng != null);
  const inDay = trip.days.find((d) => d.date.slice(0, 10) === d10(b.startAt, b.localTime));
  return stays.find((p) => p.name === b.title) ?? stays.find((p) => inDay?.items.some((it) => it.placeId === p.id));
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
