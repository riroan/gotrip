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

// "HH:mm" + 분 → "HH:mm" (자정 넘으면 24h 로 감음). 형식이 아니면 null.
export function addMinutes(hhmm: string, minutes: number): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const total = (Number(m[1]) * 60 + Number(m[2]) + minutes) % (24 * 60);
  const t = total < 0 ? total + 24 * 60 : total;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// 다음 일정 시작 시각 제안: 직전 일정 시작 + 소요(없으면 60분) + 이동(도보 가능하면 도보, 아니면
// 대략 20분) → 5분 단위 올림. 직전 일정에 시간이 없으면 제안 없음.
export function suggestStartTime(
  prev: { startTime: string | null; durationMin: number | null } | undefined,
  travelMin: number | null,
): string | null {
  if (!prev?.startTime) return null;
  const raw = (prev.durationMin ?? 60) + (travelMin ?? 20);
  const end = addMinutes(prev.startTime, raw);
  if (!end) return null;
  const [h, m] = end.split(":").map(Number);
  const rounded = Math.ceil((h * 60 + m) / 5) * 5;
  return addMinutes("00:00", rounded);
}
