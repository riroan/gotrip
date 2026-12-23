// 지난 여행에서 하루에 얼마 썼는지 — 새 여행 예산을 짤 때 "식비 하루 얼마?"의 출발점 (남의 평균이 아니라 내 기록).
import { DAILY } from "@/lib/budget-plan";

export type PastSpend = { title: string; currency: string; days: number; perDay: Record<string, number> };
type E = { amount: number; currency: string; category: string | null; spentOn: string };

const DAY = 86_400_000;
const MIN_DAYS = 3;
/** 여행 길이에 맞춰 늘리는 항목 — 숙소·기타(항공권·보험)는 여행마다 달라서 뺌 */
const SCALED = [...DAILY, "sight", "shopping"];

/** 여행 하나의 하루 평균. 적은 날이 사흘이 안 되면 null. 나누는 날은 첫날부터 마지막으로 적은 날까지 (적다 만 여행이 싸 보이지 않게) */
export function pastSpend(trip: { title: string; startDate: string; endDate: string; expenses: E[] }): PastSpend | null {
  const [from, to] = [trip.startDate.slice(0, 10), trip.endDate.slice(0, 10)];
  const during = trip.expenses.filter((e) => e.spentOn.slice(0, 10) >= from && e.spentOn.slice(0, 10) <= to);
  const n = new Map<string, number>();
  for (const e of during) n.set(e.currency, (n.get(e.currency) ?? 0) + 1);
  const currency = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!currency) return null;
  const mine = during.filter((e) => e.currency === currency);
  if (new Set(mine.map((e) => e.spentOn.slice(0, 10))).size < MIN_DAYS) return null;
  const last = mine.map((e) => e.spentOn.slice(0, 10)).sort().at(-1)!;
  const days = Math.round((Date.parse(last) - Date.parse(from)) / DAY) + 1;
  const perDay: Record<string, number> = {};
  for (const e of mine) if (e.category && SCALED.includes(e.category)) perDay[e.category] = (perDay[e.category] ?? 0) + e.amount / days;
  return Object.keys(perDay).length > 0 ? { title: trip.title, currency, days, perDay } : null;
}

const tidy = (v: number) => {
  const unit = v >= 100_000 ? 1000 : v >= 1000 ? 100 : v >= 100 ? 10 : 1;
  return Math.round(v / unit) * unit;
};

/** 예산 칸에 넣을 값 — 날마다 쓰는 항목은 하루치, 나머지는 새 여행 길이만큼 */
export function pastToItems(past: PastSpend, days: number): Record<string, number> {
  return Object.fromEntries(Object.entries(past.perDay).map(([c, v]) => [c, tidy(DAILY.includes(c) ? v : v * days)]).filter(([, v]) => (v as number) > 0));
}
