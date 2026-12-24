// 날짜 계산만 — zod 없이. 클라이언트 컴포넌트(components/ui 등)가 lib/schemas/trip 을
// 가져오면 zod 전체(~34KB gzip)가 모든 화면 번들에 딸려 들어가서 따로 뺌.

export function parseDateUtc(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

// 시작·종료(포함)로 Day 0-based 개수 계산.
// ex) 2026-04-28 ~ 2026-05-01 → 4일 (4박 3일이 아니라 4개 Day)
export function dayCountInclusive(startISO: string, endISO: string): number {
  const start = parseDateUtc(startISO).getTime();
  const end = parseDateUtc(endISO).getTime();
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diff + 1;
}

/** "2026-02-30" 처럼 모양만 맞고 없는 날짜 거르기 */
export function isRealDate(iso: string): boolean {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso.slice(0, 10) && iso >= "1900";
}

// YYYY-MM-DD + n일 → UTC 자정 Date (Day.date 계산용)
export function addDaysUtc(startISO: string, n: number): Date {
  const d = parseDateUtc(startISO);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}
