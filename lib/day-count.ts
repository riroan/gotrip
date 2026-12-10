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
