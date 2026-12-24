// 여행 결산 — 시작한 여행(지난 여행 + 여행 중)을 전부 합친 숫자. 다가오는 여행은 뺌.
import { commonCurrency, type KrwRates } from "./fx";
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

  // 통화를 넘나드는 비교(가장 큰 지출·분류 비율)는 환율이 있는 화면에서 — 여기선 통화별로만 추려 둠 (inOneCurrency)
  const biggestOf = totals.map(([c]) => {
    const e = expenses.filter((x) => x.currency === c).reduce((m, x) => (x.amount > m.amount ? x : m));
    return { name: e.memo?.trim() || null, category: e.category, amount: e.amount, currency: c, trip: e.trip.title };
  });
  const catSums = [...new Set(expenses.map((e) => e.category ?? "etc"))].map(
    (c) => [c, totalsByCurrency(expenses.filter((e) => (e.category ?? "etc") === c))] as const,
  );

  const perTrip = trips.map((t) => {
    const inMain = main ? t.expenses.filter((e) => e.currency === main).reduce((a, e) => a + e.amount, 0) : 0;
    return { id: t.id, title: t.title, startDate: t.startDate, endDate: t.endDate, days: daysOf(t), inMain, spent: totalsByCurrency(t.expenses) };
  });
  // 겹치는 여행(한 달 살기 중 다녀온 3박 4일)의 날은 한 번만
  const distinctDays = (list: typeof perTrip) =>
    new Set(list.flatMap((t) => Array.from({ length: t.days }, (_, i) => Date.parse(iso(t.startDate)) + i * DAY))).size;
  const spenders = perTrip.filter((t) => t.inMain > 0);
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
    biggestOf,
    catSums,
    years: [...byYear].sort((a, b) => b[0] - a[0]).map(([year, r]) => ({ year, ...r })),
    perTrip: [...perTrip].reverse(),
  };
}

export type TripStats = ReturnType<typeof tripStats>;

/** 돈 비교를 한 통화로 — 카드로 낸 ₩189만 숙소가 ¥12,870 짜리 쇼핑보다 큰 지출로 나오게 */
export function inOneCurrency(stats: TripStats, rates: KrwRates | null | undefined) {
  const { currency, value } = commonCurrency(stats.totals, rates);
  const sum = (list: Array<[string, number]>) => list.reduce((a, [c, v]) => a + value(v, c), 0);
  const top = <T,>(list: T[], by: (x: T) => number) => list.reduce<T | null>((m, x) => (by(x) > 0 && (!m || by(x) > by(m)) ? x : m), null);
  const perTrip = stats.perTrip.map((t) => ({ ...t, spent: sum(t.spent), perDay: sum(t.spent) / t.days }));
  return {
    currency,
    biggest: top(stats.biggestOf, (b) => value(b.amount, b.currency)),
    byCat: stats.catSums.map(([c, l]) => [c, sum(l)] as [string, number]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]),
    perTrip,
    priciest: top(perTrip, (t) => t.spent),
    priciestPerDay: top(perTrip, (t) => t.perDay),
  };
}
