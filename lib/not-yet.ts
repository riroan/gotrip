import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { kindOf } from "@/lib/pick-now";

/** 마지막 열흘(짧은 여행은 뒤 1/3) — 이때부터 '이번 주 채우기' 대신 '아직 못 가 본 곳' */
export const nearEnd = (days: number, todayIdx: number): boolean => days - 1 - todayIdx <= Math.min(10, Math.floor(days / 3));

/**
 * 귀국이 가까울 때 — 담아 두고 아직 못 가 본 곳. missed: 지난 날에 넣었다 못 간 곳, saved: 날짜를 안 정한 곳.
 * '다녀왔어' 를 거의 안 누르는 사람에겐 다 못 간 것처럼 보이니 missed 를 비움. 세탁소·마트 같은 볼일은 뺌.
 */
export function notYet(trip: Pick<TripDetail, "places" | "days">, todayIdx: number) {
  const none = { missed: [] as TripDetail["places"], saved: [] as TripDetail["places"] };
  const left = trip.days.length - 1 - todayIdx;
  // 내일이 떠나는 날이면 넣을 날이 없음
  if (todayIdx < 1 || trip.days.length < 7 || left < 2 || !nearEnd(trip.days.length, todayIdx)) return none;
  const sights = new Set(trip.places.filter(kindOf).map((p) => p.id));
  const past = trip.days.slice(0, todayIdx).flatMap((d) => d.items.filter((it) => sights.has(it.placeId)));
  const checks = past.filter((it) => it.visitedAt).length * 2 >= past.length;
  const been = new Set(trip.days.flatMap((d) => d.items.filter((it) => it.visitedAt).map((it) => it.placeId)));
  const ahead = new Set(trip.days.slice(todayIdx).flatMap((d) => d.items.map((it) => it.placeId)));
  const before = new Set(past.map((it) => it.placeId));
  const open = trip.places.filter((p) => sights.has(p.id) && !been.has(p.id) && !ahead.has(p.id));
  return { missed: checks ? open.filter((p) => before.has(p.id)) : [], saved: open.filter((p) => !before.has(p.id)) };
}
