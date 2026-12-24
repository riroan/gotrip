// 일본 숙박세 — 숙소 값에 안 들어 있고 묵는 사람마다 하룻밤씩 따로 내는 경우가 많음. 2026-12 각 지자체 안내 기준.
// 대상은 호텔·여관·민박 — 월세 계약(먼슬리 맨션)은 숙박이 아니라 임대라 목록에 없음.
type Step = [from: number, tax: number]; // 1명 1박 요금이 from 엔 이상이면 tax 엔
const STEPS: Record<string, Step[]> = {
  오사카: [[5000, 200], [15000, 400], [20000, 500]],
  교토: [[0, 200], [6000, 400], [20000, 1000], [50000, 4000], [100000, 10000]],
  후쿠오카: [[0, 200], [20000, 500]],
  삿포로: [[0, 300], [20000, 400], [50000, 1000]], // 시 + 도
  도쿄: [[10000, 100], [15000, 200]],
};
/** 도쿄는 2027-04-01 숙박부터 요금의 3% (13,000엔 미만은 면제) */
const TOKYO_RATE_FROM = "2027-04-01";

/** 1명이 하룻밤 yen 엔짜리에 묵을 때 숙박세. 모르는 도시는 null */
export function lodgingTax(city: string | null, yen: number, date: string): number | null {
  if (!city || !STEPS[city]) return null;
  if (city === "도쿄" && date >= TOKYO_RATE_FROM) return yen < 13_000 ? 0 : Math.floor((yen * 0.03) / 100) * 100;
  return STEPS[city].findLast(([from]) => yen >= from)?.[1] ?? 0;
}
