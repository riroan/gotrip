// 주간 회고 — 한 달 살기(2주+)에서 7일 블록(WEEK n, Plan 구분선과 같은 기준)이 끝나는 날 저녁에
// "이번 주 N곳 · ¥X · 최고 ★" 한 장. 하루 요약(DayDone)의 주 단위 버전.
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { totalsByCurrency } from "@/lib/money";

export type WeekRecap = {
  week: number; // 1-based
  visited: number;
  totals: [string, number][];
  best: { placeId: number; rating: number } | null;
};

export function weekRecap(trip: Pick<TripDetail, "days" | "expenses">, todayIdx: number): WeekRecap | null {
  // 7일 블록의 마지막 날, 또는 여행 마지막 날(30일 여행의 WEEK 5 처럼 7일이 안 되는 마지막 주)
  const lastDay = todayIdx === trip.days.length - 1;
  if (trip.days.length < 14 || todayIdx < 0 || (todayIdx % 7 !== 6 && !lastDay)) return null;
  const days = trip.days.slice(Math.floor(todayIdx / 7) * 7, todayIdx + 1);
  const dates = new Set(days.map((d) => d.date.slice(0, 10)));
  const items = days.flatMap((d) => d.items).filter((it) => it.visitedAt);
  let best: WeekRecap["best"] = null;
  for (const it of items) {
    if (it.rating != null && (!best || it.rating > best.rating)) best = { placeId: it.placeId, rating: it.rating };
  }
  return {
    week: Math.floor(todayIdx / 7) + 1,
    visited: items.length,
    totals: totalsByCurrency(trip.expenses.filter((e) => dates.has(e.spentOn.slice(0, 10)))),
    best,
  };
}
