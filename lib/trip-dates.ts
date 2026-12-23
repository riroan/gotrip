// 여행 날짜를 바꿀 때 정해 둔 일정을 어디로 — 여행 편집 화면과 저장이 같이 씀.
// keep: 날짜 그대로 (3/8 하코네는 3/8 에 — 비행기가 하루 이르게 잡혀 앞에 하루가 늘 때)
// shift: Day 순서대로 (Day 4 는 계속 Day 4 — 여행을 통째로 미룰 때)
export type DateMode = "keep" | "shift";
export type Span = { start: string; count: number };

const dayNum = (iso: string) => Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);

/** 바꾸기 전후가 겹치는 날 수 */
export function overlapDays(old: Span, next: Span): number {
  const [a, b] = [dayNum(old.start), dayNum(next.start)];
  return Math.max(0, Math.min(a + old.count, b + next.count) - Math.max(a, b));
}

/** 고르지 않았을 때 — 시작일만 바꿔 길이가 달라지면 날짜 그대로, 통째로 옮기거나 겹치는 날이 없으면 순서대로 */
export function defaultDateMode(old: Span, next: Span): DateMode {
  return old.count !== next.count && overlapDays(old, next) > 0 ? "keep" : "shift";
}

/** Day 번호가 몇 칸 당겨지는지와 없어지는 Day 번호. 새 번호 = 옛 번호 − by */
export function dayMoves(old: Span, next: Span, mode: DateMode): { by: number; dropped: number[] } {
  const by = mode === "keep" && overlapDays(old, next) > 0 ? dayNum(next.start) - dayNum(old.start) : 0;
  const dropped = Array.from({ length: old.count }, (_, i) => i).filter((i) => i - by < 0 || i - by >= next.count);
  return { by, dropped };
}
