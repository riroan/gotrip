// 막차 — 여행 메모의 "막차: 23:52" 또는 "막차: 평일 0:05 / 주말 23:48" 줄.
// 자정을 넘긴 막차(0:05)는 전날 밤 것이라 하루를 새벽 4시에 끊어 셈.
import { holidayOn } from "@/lib/holidays";

const DAY_END = 4 * 60;

export type LastTrain = { time: string; /** 남은 분. 지났으면 음수 */ left: number };

/** @param wall 여행지 지금 "YYYY-MM-DDTHH:MM" · 낮(막차 4시간 전보다 이르면)이나 메모가 없으면 null */
export function lastTrain(notes: string | null, wall: string, timezone: string): LastTrain | null {
  const value = /막차([^\n]*\d.*)/.exec(notes ?? "")?.[1];
  if (!value) return null;
  const clock = Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16));
  const night = clock < DAY_END;
  const date = night ? new Date(Date.parse(`${wall.slice(0, 10)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : wall.slice(0, 10);
  const time = timeFor(value, date, timezone);
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  const at = (h % 24) * 60 + m;
  const left = at + (at < DAY_END ? 1440 : 0) - (clock + (night ? 1440 : 0));
  return left > 4 * 60 ? null : { time, left };
}

function timeFor(value: string, date: string, timezone: string): string | null {
  const TIME = /(?<!\d)([01]?\d|2[0-5]):([0-5]\d)(?!\d)/;
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
  // 일본 시간표는 토·일·공휴일이 한 묶음(土休日)
  const off = wd === 0 || wd === 6 || holidayOn(timezone, date)?.kind === "holiday";
  const OFF = /(?:주말|휴일|토·?일|土休日|土日)/;
  const WEEK = /(?:평일|平日)/;
  const at = value.search(off ? OFF : WEEK);
  // 다른 요일 것만 적혀 있으면 모르는 것 — 틀린 막차를 알려 주느니 안 알려 줌
  if (at < 0 && (OFF.test(value) || WEEK.test(value))) return null;
  const m = TIME.exec(value.slice(Math.max(0, at)));
  return m ? `${m[1]}:${m[2]}` : null;
}
