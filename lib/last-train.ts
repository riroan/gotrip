// 막차 — 여행 메모의 "막차: 23:52", "막차: 평일 0:05 / 주말 23:48", "평일 막차 0:05" 줄.
// 자정을 넘긴 막차(0:05)는 전날 밤 것이라 하루를 새벽 4시에 끊어 셈.
import { holidayOn } from "@/lib/holidays";
import { to24h, weekdaysIn } from "@/lib/weekday-notes";

const DAY_END = 4 * 60;

export type LastTrain = { time: string; /** 남은 분. 지났으면 음수 */ left: number };

/** @param wall 여행지 지금 "YYYY-MM-DDTHH:MM" · 낮(막차 4시간 전보다 이르면)이나 메모가 없으면 null */
export function lastTrain(notes: string | null, wall: string, timezone: string): LastTrain | null {
  const list = parseLastTrains(notes);
  if (list.length === 0) return null;
  const clock = Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
  const night = clock < DAY_END;
  const date = night ? new Date(Date.parse(`${wall.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : wall.slice(0, 10);
  // 일본 시간표는 토·일·공휴일이 한 묶음(土休日). 요일을 하나씩 적었으면 공휴일은 일요일 것
  // 연말연시(12/30–1/3)는 평일이어도 휴일 시간표로 다님
  const yearEnd = timezone === "Asia/Tokyo" && /-(?:12-3[01]|01-0[1-3])$/.test(date);
  const holiday = yearEnd || holidayOn(timezone, date)?.kind === "holiday";
  const wd = holiday ? 0 : new Date(`${date}T00:00:00Z`).getUTCDay();
  // 다른 요일 것만 적혀 있으면 모르는 것 — 틀린 막차를 알려 주느니 안 알려 줌
  const hit = list.find((x) => x.days?.includes(wd)) ?? list.find((x) => !x.days);
  if (!hit) return null;
  const left = hit.at + (hit.at < DAY_END ? 1440 : 0) - (clock + (night ? 1440 : 0));
  // 섣달그믐 밤엔 밤새·새벽 3시까지 다니는 노선이 있음 — 끊겼다고 단정하지 않음
  if (left < 0 && timezone === "Asia/Tokyo" && date.endsWith("-12-31")) return null;
  return left > 4 * 60 ? null : { time: hit.time, left };
}

const OFF_WORD = /주말|휴일|토·?일|土休日|土日/;
const WEEK_WORD = /평일|平日/;
// 요일 글자는 낱말일 때만 — "일반"·"토요코" 의 일·토에 걸리지 않게
const DAY_WORD = /(?<![가-힣一-龥])[월화수목금토일月火水木金土日](?:요일|曜日?)?(?:\s*[·・,、~〜-]\s*[월화수목금토일月火水木金土日](?:요일|曜日?)?)*(?![가-힣一-龥])/g;

function daysOf(label: string): number[] | null {
  if (OFF_WORD.test(label)) return [0, 6];
  if (WEEK_WORD.test(label)) return [1, 2, 3, 4, 5];
  const days = weekdaysIn((label.match(DAY_WORD) ?? []).join(" "));
  return days.length > 0 ? days : null;
}

function parseLastTrains(notes: string | null): { time: string; at: number; days: number[] | null }[] {
  const out: { time: string; at: number; days: number[] | null }[] = [];
  for (const raw of (notes ?? "").split("\n")) {
    if (!raw.includes("막차")) continue;
    const line = to24h(raw);
    const start = line.indexOf("막차");
    let from = 0; // 앞 시각 다음부터 이 시각까지가 이 시각의 설명
    let days: number[] | null = null;
    for (const m of line.matchAll(/(?<![\d:])([01]?\d|2[0-5]):([0-5]\d)(?![\d:])\s*(?:[(（]([^)）]*)[)）])?/g)) {
      const label = line.slice(from, m.index);
      const own = daysOf(label);
      const after = own ? null : daysOf(m[3] ?? ""); // "23:48(주말)"
      if (own) days = own;
      from = m.index + m[0].length;
      const at = (Number(m[1]) % 24) * 60 + Number(m[2]);
      // 첫차, 또는 막차일 리 없는 시각(새벽 4시–오후 2시 — 오전·오후를 안 적은 "11:52")은 건너뜀
      if (m.index < start || /첫차|始発/.test(label) || (at >= DAY_END && at < 14 * 60)) continue;
      out.push({ time: `${m[1]}:${m[2]}`, at, days: after ?? days });
    }
  }
  return out;
}
