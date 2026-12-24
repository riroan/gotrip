// 하루·여러 날 단위로 일정을 다루는 계산 — 시각 채우기, 하루씩 미루기, 앞 일정과 겹침.
import { addMinutes, suggestStartTime } from "@/lib/time-order";
import { walkMinutes } from "@/lib/geo";

type Timed = { id: number; startTime: string | null; durationMin: number | null; visitedAt?: string | null };

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const toHHmm = (min: number) => addMinutes("00:00", min)!;

/** 직선거리로 어림한 이동 시간 — 걸을 만하면 도보, 멀면 전철(역까지 걷기·기다림 15분 + km 당 3분, 최소 20분) */
export function travelMinutes(km: number | null): number | null {
  if (km == null) return null;
  const walk = walkMinutes(km);
  // 동네에선 km 당 3분(역까지·환승), 10km 넘는 구간은 쾌속·특급이라 1.3분 — 난바→아라시야마 42km ≈ 87분
  const ride = Math.max(20, Math.round(15 + Math.min(km, 10) * 3 + Math.max(0, km - 10) * 1.3));
  return walk == null ? ride : Math.min(walk, ride);
}

/**
 * 시각이 빈 일정에 시작 시각 채우기 — 앞 일정 끝 + 이동 시간. 이미 정한 시각은 그대로 두고,
 * 다음에 정해 둔 시각까지 안 들어가면 그 항목은 비워 둠. 첫 일정은 firstStart(그 뒤 정한 시각에 못 맞추면 더 일찍).
 * now(오늘만, HH:mm): 다녀온 곳은 건너뛰고, 이미 지난 시각 대신 지금부터.
 * @returns 항목 id → 새 시작 시각
 */
export function fillStartTimes(items: Timed[], travel: (i: number) => number | null, firstStart = "10:00", now?: string | null): Map<number, string> {
  const soonest = now ? Math.ceil((toMin(now) + 5) / 10) * 10 : 0;
  if (soonest >= 24 * 60) return new Map();
  const skip = (it: Timed) => !!now && !!it.visitedAt && !it.startTime;
  const run = (first: string) => {
    const out = new Map<number, string>();
    let prev: Timed | undefined;
    items.forEach((it, i) => {
      if (it.startTime) {
        prev = it;
        return;
      }
      // 오늘은 이미 지난 일정보다 앞에 있는 빈칸도 안 채움 — 지금 시각을 넣으면 순서가 뒤집힘
      if (skip(it) || (now && items.slice(i + 1).some((x) => x.startTime && x.startTime < now))) return;
      let at = prev ? suggestStartTime(prev, travel(i)) : first;
      if (at && toMin(at) < soonest) at = toHHmm(soonest);
      const next = items.slice(i + 1).find((x) => x.startTime)?.startTime;
      // 바로 다음이 정해 둔 시각이면 거기 가는 시간도 (어림값이라 5분은 봐줌 — scheduleClash 와 같게)
      const go = items[i + 1]?.startTime ? (travel(i + 1) ?? 0) : 0;
      // 자정을 넘기거나 다음에 정해 둔 시각까지 못 끝내면 비워 둠
      if (!at || (prev && at <= prev.startTime!) || (next && toMin(at) + (it.durationMin ?? 60) + go >= toMin(next) + (go ? 5 : 1))) return;
      out.set(it.id, at);
      prev = { ...it, startTime: at };
    });
    return out;
  };
  const blanks = items.filter((it) => !it.startTime && !skip(it)).length;
  const out = run(firstStart);
  if (out.size === blanks || items[0]?.startTime) return out;
  // 점심 예약이 11:00 인데 앞에 두 곳 — 30분씩 당겨 다 들어가는 가장 늦은 출발 시각 (아침 7시까지)
  for (let m = toMin(firstStart) - 30; m >= Math.max(7 * 60, soonest); m -= 30) {
    const earlier = run(toHHmm(m));
    if (earlier.size === blanks) return earlier;
  }
  return out;
}

/** 앞의 시각 있는 일정과 부딪히는지 — 겹치거나(overlap), 이동 시간이 모자라거나(tight) */
export function scheduleClash(
  items: Timed[],
  i: number,
  travel: number | null,
): { kind: "overlap" | "tight"; end: string; minutes: number } | null {
  const it = items[i];
  const prev = items[i - 1];
  // 머무는 시간을 적은 바로 앞 일정만 — 안 적은 곳까지 어림잡아 경고하면 잔소리
  if (!it?.startTime || !prev?.startTime || !prev.durationMin || it.startTime < prev.startTime) return null;
  const endMin = toMin(prev.startTime) + prev.durationMin;
  const gap = toMin(it.startTime) - endMin;
  const end = toHHmm(endMin);
  if (gap < 0) return { kind: "overlap", end, minutes: -gap };
  // 어림값이라 5분 이상 모자랄 때만
  if (travel != null && travel - gap >= 5) return { kind: "tight", end, minutes: gap };
  return null;
}

/**
 * from 날 일정부터 하루씩 뒤로 — 첫 빈 날이 밀린 만큼을 흡수해서 그 뒤는 그대로.
 * 빈 날이 없으면 마지막 날에 합쳐짐. 바뀐 날만 (index → 새 items). 마지막 날은 밀 곳이 없어 빈 Map.
 */
type PushDay<T> = { items: T[]; title?: string | null };
// 이름만 붙인 날("쉬는 날")도 계획이 있는 날 — 밀려온 일정이 그 위에 얹히지 않게
const blank = <T>(d: PushDay<T>) => d.items.length === 0 && !d.title;
function pushGap<T>(days: PushDay<T>[], from: number): number | null {
  const last = days.length - 1;
  if (from < 0 || from >= last || blank(days[from])) return null;
  const gap = days.findIndex((d, i) => i > from && blank(d));
  return gap < 0 ? last : gap;
}

export function pushDays<T>(days: PushDay<T>[], from: number): Map<number, T[]> {
  const out = new Map<number, T[]>();
  const gap = pushGap(days, from);
  if (gap == null) return out;
  for (let i = gap; i > from; i--) out.set(i, [...days[i - 1].items, ...(i === gap ? days[i].items : [])]);
  out.set(from, []);
  return out;
}

/** 하루 이름도 일정을 따라 하루씩 뒤로 — 바뀌는 날만 */
export function pushTitles<T>(days: PushDay<T>[], from: number): Map<number, string | null> {
  const out = new Map<number, string | null>();
  const gap = pushGap(days, from);
  if (gap == null) return out;
  for (let i = gap; i >= from; i--) {
    const moved = i === from ? null : days[i - 1].title;
    // 마지막 날에 합쳐질 땐 두 이름 다
    const next = [moved, i === gap && i !== from ? days[i].title : null].filter(Boolean).join(" · ").slice(0, 60) || null;
    if (next !== (days[i].title ?? null)) out.set(i, next);
  }
  return out;
}

/**
 * 앞 일정 끝과 이 일정 사이에 이동을 빼고 남는 시간(분) — 2시간 이상일 때만. 머무는 시간을 안 적었으면 1시간으로 봄.
 * now(오늘만, HH:mm): 앞 일정이 끝나고 이미 흘러간 시간은 빼고 셈.
 */
export function freeGap(items: Timed[], i: number, travel: number | null, now?: string | null): number | null {
  const it = items[i];
  const prev = items[i - 1];
  if (!it?.startTime || !prev?.startTime) return null;
  const from = Math.max(toMin(prev.startTime) + (prev.durationMin ?? 60), now ? toMin(now) : 0);
  const gap = toMin(it.startTime) - from - (travel ?? 20);
  return gap >= 120 ? Math.floor(gap / 30) * 30 : null;
}

export function gapLabel(min: number): string {
  const h = Math.floor(min / 60);
  return `${h}시간${min % 60 ? " 반" : ""}`;
}

/**
 * 늦었을 때 — 아직 안 간 일정의 시작 시각을 minutes 만큼 뒤로. 다녀온 곳·이미 끝났을 일정·예약(fixed)은 그대로.
 * 자정을 넘기는 건 옮기지 않고, 옮기지 않은 일정을 그 앞 일정이 앞지르지 않게.
 * @returns 항목 id → 새 시작 시각
 */
export function delayRest(
  items: Timed[],
  minutes: number,
  now: string,
  fixed: (id: number) => boolean,
): Map<number, string> {
  const out = new Map<number, string>();
  let limit = 24 * 60;
  for (const it of [...items].reverse()) {
    if (!it.startTime || it.visitedAt) continue;
    const start = toMin(it.startTime);
    // 예약은 그 시각 그대로 — 앞 일정이 예약 뒤로 넘어가지 않게
    if (fixed(it.id)) {
      limit = Math.min(limit, start);
      continue;
    }
    if (start + (it.durationMin ?? 60) <= toMin(now) || start + minutes >= limit) {
      limit = Math.min(limit, start + 1);
      continue;
    }
    out.set(it.id, toHHmm(start + minutes));
  }
  return new Map([...out].reverse());
}

export type LeaveHint = { kind: "at"; time: string; inMin: number } | { kind: "now" } | { kind: "late"; min: number };

/**
 * 지금 있는 곳에서 몇 시에 나가면 되는지 — 어림한 이동 시간 + 5분 여유.
 * 이미 거기 있거나(150m), 너무 멀거나(100km+), 나갈 때까지 3시간 넘게 남았으면(그때 있을 곳을 모름) null.
 */
export function leaveHint(start: string | null, now: string, km: number | null): LeaveHint | null {
  if (!start || km == null || km < 0.15 || km > 100) return null;
  const travel = travelMinutes(km)!;
  const left = toMin(start) - toMin(now);
  if (left < 0) return null;
  const inMin = left - travel - 5;
  if (inMin > 180) return null;
  if (inMin > 0) return { kind: "at", time: toHHmm(toMin(now) + inMin), inMin };
  const late = travel - left;
  return late > 0 ? { kind: "late", min: late } : { kind: "now" };
}

/**
 * 지금 나가면 얼마나 늦는지(분, 5분 단위로 올림) — 시작 시각이 지난 일정도. 15분 이하는 null.
 * 이미 시작한 일정은 근처(500m)에 있거나 머물 시간의 절반이 지났으면(다녀왔거나 건너뛴 것) null.
 */
export function lateBy(start: string | null, stay: number, now: string, km: number | null): number | null {
  if (!start || km == null || km > 100) return null;
  const passed = toMin(now) - toMin(start);
  if (km < 0.5 || passed > stay / 2) return null;
  const late = Math.ceil((passed + travelMinutes(km)!) / 5) * 5;
  return late > 15 ? late : null;
}

/** 90 → "1시간 30분" */
export const minutesLabel = (min: number) => [min >= 60 && `${Math.floor(min / 60)}시간`, min % 60 > 0 && `${min % 60}분`].filter(Boolean).join(" ");

/** 내일 첫 일정에 맞춰 숙소를 나설 시각 (이동 어림 + 5분, 5분 단위로 이르게). 바로 앞이거나 전날로 넘어가면 null */
export function departAt(start: string | null, km: number | null): string | null {
  if (!start || km == null || km < 0.3 || km > 100) return null;
  const at = Math.floor((toMin(start) - travelMinutes(km)! - 5) / 5) * 5;
  return at > 0 ? toHHmm(at) : null;
}
