// 여행 결산 — 시작한 여행(지난 여행 + 여행 중)을 전부 합친 숫자. 다가오는 여행은 뺌.
import { totalsByCurrency } from "./money";

export type StatsTrip = {
  id: number;
  title: string;
  startDate: string; // ISO
  endDate: string;
  places: number;
  visited: number;
  expenses: Array<{ amount: number; currency: string; category: string | null; memo: string | null }>;
};

const DAY = 86_400_000;
const iso = (s: string) => s.slice(0, 10);

export function tripStats(all: StatsTrip[], today: string) {
  const trips = all.filter((t) => iso(t.startDate) <= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  // 여행 중이면 오늘까지만 센 날 수
  const daysOf = (t: StatsTrip) => {
    const end = iso(t.endDate) < today ? iso(t.endDate) : today;
    return Math.round((Date.parse(end) - Date.parse(iso(t.startDate))) / DAY) + 1;
  };
  const expenses = trips.flatMap((t) => t.expenses.map((e) => ({ ...e, trip: t })));
  const totals = totalsByCurrency(expenses);
  const main = totals[0]?.[0] ?? null;
  const inMain = expenses.filter((e) => e.currency === main);

  // 단골 — 메모(가게 이름)가 같은 지출이 2번 이상. 대소문자·앞뒤 공백 무시.
  const byName = new Map<string, { name: string; count: number; trips: Set<number> }>();
  for (const e of expenses) {
    const name = e.memo?.trim();
    // 지하철·코인로커·관리비는 자주 써도 '단골 가게' 가 아님
    if (!name || e.category === "transport" || e.category === "stay" || /코인\s*(?:로커|락커|라커)|충전|환전|수수료/.test(name)) continue;
    const r = byName.get(name.toUpperCase()) ?? { name, count: 0, trips: new Set<number>() };
    r.count++;
    r.trips.add(e.trip.id);
    byName.set(name.toUpperCase(), r);
  }
  const regulars = [...byName.values()]
    .filter((r) => r.count >= 2)
    .sort((a, b) => b.count - a.count || b.trips.size - a.trips.size)
    .slice(0, 5)
    .map((r) => ({ name: r.name, count: r.count, trips: r.trips.size }));

  const biggest = inMain.reduce<(typeof inMain)[number] | null>((m, e) => (!m || e.amount > m.amount ? e : m), null);
  const byCat = new Map<string, number>();
  for (const e of inMain) byCat.set(e.category ?? "etc", (byCat.get(e.category ?? "etc") ?? 0) + e.amount);

  const perTrip = trips.map((t) => {
    const spent = main ? t.expenses.filter((e) => e.currency === main).reduce((a, e) => a + e.amount, 0) : 0;
    return { id: t.id, title: t.title, startDate: t.startDate, endDate: t.endDate, days: daysOf(t), spent, perDay: spent / daysOf(t) };
  });
  // 겹치는 여행(한 달 살기 중 다녀온 3박 4일)의 날은 한 번만
  const distinctDays = (list: typeof perTrip) =>
    new Set(list.flatMap((t) => Array.from({ length: t.days }, (_, i) => Date.parse(iso(t.startDate)) + i * DAY))).size;
  const spenders = perTrip.filter((t) => t.spent > 0);
  // 겹치는 여행의 날은 한 번만 — 맨 위 '모두 n일' 과 맞게
  const byYear = new Map<number, { trips: number; days: number }>();
  for (const y of new Set(perTrip.map((t) => Number(t.startDate.slice(0, 4))))) {
    const list = perTrip.filter((t) => Number(t.startDate.slice(0, 4)) === y);
    byYear.set(y, { trips: list.length, days: distinctDays(list) });
  }

  return {
    trips: trips.length,
    days: distinctDays(perTrip),
    /** 하루 평균을 나눌 날 수 — 그 통화를 쓴 여행만 */
    spendDays: distinctDays(spenders),
    places: trips.reduce((a, t) => a + t.places, 0),
    visited: trips.reduce((a, t) => a + t.visited, 0),
    totals,
    main,
    count: expenses.length,
    regulars,
    biggest: biggest && { name: biggest.memo?.trim() || null, category: biggest.category, amount: biggest.amount, trip: biggest.trip.title },
    byCat: [...byCat].sort((a, b) => b[1] - a[1]),
    priciest: spenders.reduce<(typeof perTrip)[number] | null>((m, t) => (!m || t.spent > m.spent ? t : m), null),
    priciestPerDay: spenders.reduce<(typeof perTrip)[number] | null>((m, t) => (!m || t.perDay > m.perDay ? t : m), null),
    years: [...byYear].sort((a, b) => b[0] - a[0]).map(([year, r]) => ({ year, ...r })),
    perTrip: [...perTrip].reverse(),
  };
}

export type TripStats = ReturnType<typeof tripStats>;
