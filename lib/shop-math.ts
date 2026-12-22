// 마트에서 — 할인 스티커(2割引·半額)와 용량이 다른 두 물건 비교.

/** 진열대 스티커 표기 → 깎아 주는 % ('3割引' 은 30% 할인 — 30% 가격이 아님) */
export const JP_DISCOUNTS = [
  { off: 10, label: "1割引" },
  { off: 20, label: "2割引" },
  { off: 30, label: "3割引" },
  { off: 50, label: "半額" },
] as const;

/** 할인 뒤 금액 (엔 미만 버림) */
export const discounted = (amount: number, off: number) => Math.floor((Math.round(amount) * (100 - off)) / 100);

export type Offer = { price: number; size: number };

/** 100(g·ml)당 값과 더 싼 쪽, 얼마나 싼지(%). 한쪽이라도 비면 null */
export function compareOffers(a: Offer, b: Offer): { per100: [number, number]; cheaper: 0 | 1 | null; pct: number } | null {
  if (![a.price, a.size, b.price, b.size].every((v) => v > 0)) return null;
  const pa = (a.price / a.size) * 100;
  const pb = (b.price / b.size) * 100;
  const pct = Math.round((1 - Math.min(pa, pb) / Math.max(pa, pb)) * 100);
  return { per100: [pa, pb], cheaper: pct === 0 ? null : pa < pb ? 0 : 1, pct };
}
