// 하루 일정의 시간 순서 점검. 드래그·동선 정리 후 "15:00 다음에 14:00" 처럼 뒤바뀐 걸 잡아냄.
type Timed = { id: number; startTime: string | null };

// 바로 앞의 시간 있는 항목보다 이른 시각인 항목 id (시간 없는 항목은 건너뜀).
export function outOfOrderIds(items: Timed[]): Set<number> {
  const out = new Set<number>();
  let last: string | null = null;
  for (const it of items) {
    if (!it.startTime) continue;
    if (last && it.startTime < last) out.add(it.id);
    else last = it.startTime;
  }
  return out;
}

// 시간순 정렬 — 시간 있는 항목끼리 시각순으로 자리를 바꾸고, 시간 없는 항목은 제자리 유지
// (사용자가 일부러 "점심 후 아무 때나" 같은 위치에 둔 의도 보존).
export function sortByTime<T extends Timed>(items: T[]): T[] {
  const timed = items.filter((it) => it.startTime).sort((a, b) => a.startTime!.localeCompare(b.startTime!));
  let k = 0;
  return items.map((it) => (it.startTime ? timed[k++] : it));
}
