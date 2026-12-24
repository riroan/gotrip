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

// 다른 날에서 옮겨 온 것 끼워 넣기 — 시각이 있으면 그 시각 자리에, 없으면 맨 앞에. 원래 있던 것끼리의 순서는 그대로.
export function mergeByTime<T extends { startTime: string | null }>(moving: T[], items: T[]): T[] {
  const out = [...moving.filter((it) => !it.startTime), ...items];
  for (const m of moving) {
    if (!m.startTime) continue;
    const at = out.findIndex((it) => it.startTime && it.startTime > m.startTime!);
    out.splice(at < 0 ? out.length : at, 0, m);
  }
  return out;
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
  if (!end || end <= prev.startTime) return null; // 자정을 넘김 — 다음 날 새벽을 이 날 시각으로 적으면 맨 앞으로 감
  const [h, m] = end.split(":").map(Number);
  const rounded = Math.ceil((h * 60 + m) / 5) * 5;
  return rounded < 24 * 60 ? addMinutes("00:00", rounded) : null;
}

// 하루 일정의 시간 범위 "09:00–18:30" — 첫 시각 ~ 마지막 시각(+소요). 시간 있는 항목이 없으면 null.
export function daySpan(items: { startTime: string | null; durationMin: number | null }[]): string | null {
  const timed = items.filter((it) => it.startTime);
  if (timed.length === 0) return null;
  const first = timed.reduce((m, it) => (it.startTime! < m ? it.startTime! : m), timed[0].startTime!);
  let lastEnd = first;
  for (const it of timed) {
    const end = addMinutes(it.startTime!, it.durationMin ?? 0) ?? it.startTime!;
    // 자정을 넘긴 종료는 비교가 어긋나므로 시작 기준으로만
    const cand = end < it.startTime! ? it.startTime! : end;
    if (cand > lastEnd) lastEnd = cand;
  }
  return first === lastEnd ? first : `${first}–${lastEnd}`;
}
