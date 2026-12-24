// 원화 환산 (대략). 환율 = 해당 통화 1단위당 원화. 기록은 원래 통화 그대로 두고 표시만 "≈ ₩".

export type KrwRates = Record<string, number>;

// 통화별 합계 → 원화 합계. 환율 모르는 통화가 섞이면 null (일부만 더한 숫자는 오해 소지).
export function totalInKrw(totals: Array<[string, number]>, rates: KrwRates): number | null {
  let sum = 0;
  for (const [cur, amt] of totals) {
    const r = cur === "KRW" ? 1 : rates[cur];
    if (r == null || !Number.isFinite(r)) return null;
    sum += amt * r;
  }
  return Math.round(sum);
}

/** 여러 통화를 비교·합산할 하나의 통화 — 환율을 다 알면 원화, 하나라도 모르거나 원래 한 통화뿐이면 주 통화(나머지는 0) */
export function commonCurrency(totals: Array<[string, number]>, rates: KrwRates | null | undefined): { currency: string | null; value: (amount: number, currency: string) => number } {
  const main = totals[0]?.[0] ?? null;
  if (totals.length > 1 && rates && totalInKrw(totals, rates) != null) return { currency: "KRW", value: (a, c) => (c === "KRW" ? a : a * rates[c]) };
  return { currency: main, value: (a, c) => (c === main ? a : 0) };
}

/** 환율 한 줄에 쓸 단위 — "1엔 ≈ ₩9", "1동 ≈ ₩0" 이 되지 않게 100·1000 단위로 */
export function rateUnit(rate: number): number {
  return [1, 100, 1000].find((u) => rate * u >= 20) ?? 10000;
}

/** 새로 못 받았을 때 전에 받아 둔 환율로 — 끊긴 연결이 멀쩡한 환율을 빈 값으로 덮지 않게 */
export function lastRates(cached: Array<KrwRates | null | undefined>, want: string[]): KrwRates {
  const out: KrwRates = {};
  for (const r of cached) for (const c of want) if (r?.[c] && !out[c]) out[c] = r[c];
  return out;
}

// Frankfurter 응답 (base=KRW, KRW→X) → X 1단위당 원화
export function invertRates(fromKrw: Record<string, number>): KrwRates {
  const out: KrwRates = {};
  for (const [cur, r] of Object.entries(fromKrw)) if (r > 0) out[cur] = 1 / r;
  return out;
}
