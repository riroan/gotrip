// 날짜 미정으로 모아 둔 곳을 여러 날에 나눠 넣기 — 가까운 곳끼리 묶어 빈 날에.
// ponytail: 욕심쟁이 묶기(가장 가까운 것부터). 한 달·수십 곳이면 충분하고, 결과는 넣기 전에 보여 주고 고름.
import { haversineKm } from "@/lib/geo";
import { inAreas, type Area } from "@/lib/areas";
import { optimizeRoute } from "@/lib/route-order";

type P = { id: number; lat: number | null; lng: number | null };

export type SpreadDay<T extends P> = {
  iso: string;
  /** 이미 그날 있는 곳 */
  places: T[];
  /** 넣지 않을 날 (지난 날·오늘·이동하는 날) */
  skip?: boolean;
  /** 하루 이름에 적은 동네 — 그 안의 곳만 ("하코네 당일치기" 처럼 skip 인 날도 그 동네 곳은 넣음) */
  areas?: Area[];
};

const NEAR_KM = 1.5; // 이미 잡힌 곳 옆이면 그날에
const GROUP_KM = 2.5; // 빈 날에 같이 묶을 거리
const SAME_CITY_KM = 20; // 빈 날이 모자라면 — 전철로 한 번에 갈 만한 날까지

/**
 * @param fits  그날 갈 수 있는지 — 휴무·다른 도시면 false
 * @param score 그날이 얼마나 좋은지 — 날씨 등. 같으면 이른 날
 * @param fixed 예약 때문에 날이 정해진 곳 → 날 순서(없으면 null)
 * @param even  앞에서부터 채우지 않고 빈 날 사이에 골고루 — 한 달 여행이 첫 주에 몰리지 않게
 * @returns plan: 날 순서 → 새로 넣을 곳(걷기 좋은 순서), left: 넣을 날을 못 찾은 곳
 */
export function spreadPlaces<T extends P>(
  places: T[],
  days: SpreadDay<T>[],
  { fits = () => true, score = () => 0, fixed = () => null, max = 3, even = false }: {
    fits?: (p: T, iso: string) => boolean;
    score?: (p: T, iso: string) => number;
    fixed?: (p: T) => number | null;
    max?: number;
    even?: boolean;
  } = {},
): { plan: Map<number, T[]>; left: T[] } {
  // 골고루: 몇 날에 나눠질지 먼저 세어 보고, 그만큼 띄움
  let stride = 1;
  if (even) {
    const free = (i: number) => !days[i].skip && !days[i].areas?.length && days[i].places.length === 0;
    const used = [...spreadPlaces(places, days, { fits, score, fixed, max }).plan.keys()].filter(free).length;
    stride = Math.max(1, Math.floor(days.filter((_, i) => free(i)).length / Math.max(1, used)));
  }
  const plan = new Map<number, T[]>();
  const add = (i: number, p: T) => plan.set(i, [...(plan.get(i) ?? []), p]);
  const at = (i: number) => [...days[i].places, ...(plan.get(i) ?? [])];
  const left: T[] = [];

  let pool: T[] = [];
  for (const p of places) {
    const day = fixed(p);
    if (day != null) add(day, p);
    else if (p.lat == null || p.lng == null) left.push(p); // 위치를 모르면 어디 묶을지 모름
    else pool.push(p);
  }

  // 0) 이름에 적은 동네 안이면 그날에 — 중심에 가까운 곳부터 자리를 채움
  const wants = pool
    .flatMap((p) =>
      days.flatMap((d, i) => {
        const km = d.areas?.length ? inAreas(p, d.areas) : null;
        return km != null && fits(p, d.iso) ? [{ p, i, km }] : [];
      }),
    )
    .sort((a, b) => a.km - b.km || a.i - b.i);
  const placed = new Set<T>();
  for (const { p, i } of wants) {
    if (placed.has(p) || at(i).length >= max) continue;
    placed.add(p);
    add(i, p);
  }
  pool = pool.filter((p) => !placed.has(p));

  // 1) 이미 잡힌 곳 바로 옆이면 그날에 (자리가 있을 때)
  pool = pool.filter((p) => {
    let best: { i: number; km: number } | null = null;
    days.forEach((d, i) => {
      const here = at(i);
      if (d.skip || d.areas?.length || here.length === 0 || here.length >= max || !fits(p, d.iso)) return;
      for (const q of here) {
        const km = haversineKm(p, q);
        if (km != null && km <= NEAR_KM && (!best || km < best.km)) best = { i, km };
      }
    });
    if (!best) return true;
    add((best as { i: number }).i, p);
    return false;
  });

  // 2) 남은 곳은 가까운 것끼리 묶어 빈 날에
  while (pool.length > 0) {
    const [seed] = pool;
    const group = pool
      .map((p) => ({ p, km: haversineKm(seed, p) ?? Infinity }))
      .filter((x) => x.km <= GROUP_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, max)
      .map((x) => x.p);
    let best: { i: number; ok: T[]; s: number } | null = null;
    for (const [i, d] of days.entries()) {
      if (d.skip || d.areas?.length || at(i).length > 0) continue;
      const ok = group.filter((p) => fits(p, d.iso));
      if (!ok.includes(seed)) continue; // 기준이 되는 곳은 꼭 들어가야 끝이 남
      let s = ok.length * 10 + ok.reduce((n, p) => n + score(p, d.iso), 0);
      if (stride > 1) {
        // 뭔가 있는 날에서 stride 만큼 떨어지면 만점 (한 곳 덜 들어가는 것보다는 약하게)
        const gap = days.reduce((m, _, j) => (at(j).length > 0 ? Math.min(m, Math.abs(i - j)) : m), stride);
        s += (gap / stride) * 9;
      }
      if (!best || s > best.s) best = { i, ok, s };
    }
    if (!best) {
      left.push(seed);
      pool = pool.slice(1);
      continue;
    }
    const { i, ok } = best;
    ok.forEach((p) => add(i, p));
    pool = pool.filter((p) => !ok.includes(p));
  }

  // 3) 빈 날이 모자라 못 넣은 곳은 자리가 남은 날에 — 덜 찬 날부터, 가까운 순
  const still = left.splice(0);
  for (const p of still) {
    let best: { i: number; n: number; km: number } | null = null;
    days.forEach((d, i) => {
      const here = at(i);
      if (d.skip || d.areas?.length || here.length === 0 || here.length >= max || !fits(p, d.iso)) return;
      const km = Math.max(...here.map((q) => haversineKm(p, q) ?? Infinity));
      if (km <= SAME_CITY_KM && (!best || here.length < best.n || (here.length === best.n && km < best.km))) best = { i, n: here.length, km };
    });
    if (best) add((best as { i: number }).i, p);
    else left.push(p);
  }

  for (const [i, ps] of plan) plan.set(i, optimizeRoute(ps, (p) => p));
  return { plan: new Map([...plan].sort((a, b) => a[0] - b[0])), left };
}
