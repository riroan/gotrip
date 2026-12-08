"use client";

// 여행지 시간대가 기기와 다르면 현지 시각 칩 ("현지 14:20 · -7h") — 트리플의 현지 시간 표시.
// 한국에서 계획할 때 "지금 거기 몇 시?" 를, 현지에선 폰 시간대가 안 바뀐 경우를 보정.
// 서버 렌더에선 숨김 (기기 시간대를 모름) → hydration 불일치 없음.
import { useSyncExternalStore } from "react";

function subscribeMinute(cb: () => void) {
  const id = setInterval(cb, 15_000);
  return () => clearInterval(id);
}
const minuteSnapshot = () => Math.floor(Date.now() / 60_000);
const serverSnapshot = () => null;

// 해당 시간대의 UTC 오프셋(분)
export function offsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

export function LocalClock({
  timeZone,
  render,
}: {
  timeZone: string;
  render: (label: string) => React.ReactNode;
}) {
  const minute = useSyncExternalStore(subscribeMinute, minuteSnapshot, serverSnapshot);
  if (minute == null) return null;
  const now = new Date(minute * 60_000);
  let tripOffset: number;
  try {
    tripOffset = offsetMinutes(timeZone, now);
  } catch {
    return null; // 잘못된 timezone 문자열
  }
  const deviceOffset = -now.getTimezoneOffset();
  const diff = tripOffset - deviceOffset;
  if (diff === 0) return null;
  const time = new Intl.DateTimeFormat("ko-KR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const h = diff / 60;
  const diffLabel = `${h > 0 ? "+" : ""}${Number.isInteger(h) ? h : h.toFixed(1)}h`;
  return <>{render(`현지 ${time} · ${diffLabel}`)}</>;
}
