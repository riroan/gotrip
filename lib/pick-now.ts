// 지금 갈 만한 곳 — 저장해 둔 곳과 다녀와서 또 갈 만한 곳을, 지금 열려 있고 가까운 순으로.
import type { TripDetail } from "@/lib/hooks/trip-data/core";
import { haversineKm } from "@/lib/geo";
import { airportBy, isDomesticRoute } from "@/lib/airports";
import { bookingEventsOn } from "@/lib/booking-time";
import { travelMinutes } from "@/lib/day-plan";
import { minutesToClose, museumMaybeClosed, noHoursThatDay, openHours, outsideHours } from "@/lib/weekday-notes";
import { shutOn } from "@/lib/year-end";

type Place = TripDetail["places"][number];
export type PickKind = "food" | "cafe" | "see";

export type Candidate = {
  place: Place;
  km: number | null;
  /** closed: 지금(오늘) 못 감 · maybe: 휴관일 듯 · open: 메모상 영업 중 · unknown: 영업시간을 안 적음 */
  state: "open" | "maybe" | "unknown" | "closed";
  /** 화면에 보일 한마디 */
  label: string | null;
  /** 다녀온 날 순서(마지막)·횟수·가장 높은 별점 */
  last: number | null;
  times: number;
  rating: number | null;
  /** 나중 날에 넣어 둔 항목 (오늘로 당기기) */
  later: { itemId: number; dayIdx: number } | null;
};

// 볼일 보러 가는 곳 — '볼거리' 로 권할 건 아님
const ERRAND = /코인 ?란도리|코인 ?세탁|세탁소|빨래방|헬스|피트니스|fitness|\bgym\b|(?<!스)마트(?!료)|슈퍼(?!\s?(?:닌텐도|포테이토|키즈|마리오|소닉))|드럭|약국|병원|의원|치과|은행(?!나무|잎)|\bATM\b|우체국|(?:구청|시청)$|[로라]커(?![가-힣])|편의점|コインランドリー|スーパー(?!・?(?:ニンテンドー|ポテト|キッズ|マリオ))|ドラッグ|薬局|病院|郵便局|銀行/i;

export const kindOf = (p: Candidate["place"]): PickKind | null =>
  p.category === "stay" || ((p.category ?? "etc") === "etc" && [p.alias, p.name].some((n) => n && ERRAND.test(n))) ? null : p.category === "food" ? "food" : p.category === "cafe" ? "cafe" : "see";

const ORDER = { open: 0, unknown: 0, maybe: 1, closed: 2 } as const;
const MAX_KM = 30; // 지금 바로 갈 거리 — 다른 도시에 저장한 곳은 빼고

export function pickNow(
  trip: { places: TripDetail["places"]; days: TripDetail["days"]; timezone: string },
  { kind, todayIdx, wall, origin }: { kind: PickKind; todayIdx: number; wall: string; origin: { lat: number; lng: number } | null },
): Candidate[] {
  const date = trip.days[todayIdx]?.date.slice(0, 10);
  if (!date) return [];
  const today = new Set(trip.days[todayIdx].items.map((it) => it.placeId));
  const seen = new Map<number, { last: number; times: number; rating: number | null }>();
  const later = new Map<number, { itemId: number; dayIdx: number }>();
  trip.days.forEach((d, i) => {
    for (const it of d.items) {
      if (it.visitedAt) {
        const s = seen.get(it.placeId);
        const rating = Math.max(s?.rating ?? 0, it.rating ?? 0) || null;
        seen.set(it.placeId, { last: i, times: (s?.times ?? 0) + 1, rating });
      } else if (i > todayIdx && !later.has(it.placeId)) later.set(it.placeId, { itemId: it.id, dayIdx: i });
    }
  });
  const out: Candidate[] = [];
  for (const place of trip.places) {
    if (kindOf(place) !== kind || today.has(place.id)) continue;
    const s = seen.get(place.id);
    if (s?.rating != null && s.rating <= 2) continue; // 별로였던 곳은 안 권함
    const km = origin ? haversineKm(origin, place) : null;
    if (km != null && km > MAX_KM) continue;
    out.push({ place, km, ...openState(place, date, wall, trip.timezone, travelMinutes(km)), last: s?.last ?? null, times: s?.times ?? 0, rating: s?.rating ?? null, later: later.get(place.id) ?? null });
  }
  return out.sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.km ?? Infinity) - (b.km ?? Infinity) || (b.rating ?? 0) - (a.rating ?? 0));
}

/** 오늘 남은 약속 — 여섯 시간 안의 비행기(공항에 있을 시각)·기차·식당 예약. 그 전에 돌아올 수 있는 곳을 고르게 */
export function nextFixed(bookings: TripDetail["bookings"], date: string, wall: string): { title: string; what: string; time: string; left: number } | null {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const list = bookingEventsOn(bookings, date).flatMap((e) => {
    if (e.label !== "출발" && e.label !== "예약") return [];
    const by = e.booking.kind === "flight" ? airportBy(e.time, isDomesticRoute(`${e.booking.title} ${e.booking.location ?? ""}`)) : null;
    const time = by && !by.prevDay ? by.time : e.time;
    return [{ title: e.booking.title, what: by ? "공항까지" : e.label, time, left: min(time) - min(wall) }];
  });
  return list.filter((x) => x.left > 0 && x.left <= 6 * 60).sort((a, b) => a.left - b.left)[0] ?? null;
}

function openState(p: Place, date: string, wall: string, timezone: string, travel: number | null): { state: Candidate["state"]; label: string | null } {
  // 새벽엔 어제 저녁에 연 곳(18–26시)이 아직 하는지부터 — 오늘 휴무·영업시간은 아침부터의 얘기
  const clock = Number(wall.slice(0, 2)) * 60 + Number(wall.slice(3, 5));
  if (clock < 6 * 60) {
    const eve = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const late = shutOn(p, eve) ? undefined : openHours(p.notes, eve).find((r) => clock + 1440 >= r.open && clock + 1440 < r.close);
    if (late) {
      const left = late.close - clock - 1440;
      if (travel != null && left <= travel) return { state: "closed", label: "가는 동안 닫아" };
      return { state: "open", label: left <= 60 ? `${left}분 뒤 닫음` : "영업 중" };
    }
    const hours = openHours(p.notes, date);
    if (hours.length > 0 && !hours.some((r) => clock >= r.open && clock < r.close)) return { state: "closed", label: "지금 닫힘" };
  }
  if (shutOn(p, date) || noHoursThatDay(p.notes, date)) return { state: "closed", label: "오늘 쉬는 날" };
  const out = outsideHours(p.notes, wall, date);
  if (out) {
    // 저녁에 다시 여는 곳(중간 휴식)이면 언제 여는지
    const now = Number(wall.slice(0, 2)) * 60 + Number(wall.slice(3, 5));
    const next = openHours(p.notes, date).map((r) => r.open).filter((o) => o > now).sort((a, b) => a - b)[0];
    return { state: "closed", label: next == null ? "지금 닫힘" : `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")} 에 열어` };
  }
  const left = minutesToClose(p.notes, wall, date);
  if (left != null && travel != null && left <= travel) return { state: "closed", label: "가는 동안 닫아" };
  // 12/31–1/3 — 평소 영업시간이 안 맞는 날. 메모에 연말연시를 적어 둔 곳은 그대로 믿음
  if (timezone === "Asia/Tokyo" && /-(?:12-31|01-0[1-3])$/.test(date) && !/연말|연시|신정|무휴|年末|年始|元[日旦]|無休|1\s*[/월月]\s*[1-3](?!\d)/.test(p.notes ?? ""))
    return { state: "maybe", label: "연말연시라 쉴 수 있어" };
  if (left != null) return { state: "open", label: left <= 60 ? `${left}분 뒤 닫음` : "영업 중" };
  if (timezone === "Asia/Tokyo" && museumMaybeClosed(p, date)) return { state: "maybe", label: "휴관일 듯" };
  return { state: "unknown", label: null };
}

/** 하나 골라 주기 — 갈 수 있는 곳 중 가까운 8곳에서, 방금 고른 건 빼고 */
export function pickOne(list: Candidate[], prevId: number | null, rnd: () => number = Math.random): Candidate | null {
  const ok = list.filter((x) => x.state !== "closed").slice(0, 8);
  const pool = ok.length > 1 ? ok.filter((x) => x.place.id !== prevId) : ok;
  return pool[Math.floor(rnd() * pool.length)] ?? null;
}
