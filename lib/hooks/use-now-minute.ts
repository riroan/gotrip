"use client";

// 분 단위 "지금" — 서버 렌더에선 null (서버(UTC)와 기기의 시각·시간대가 달라 hydration 불일치가 나므로
// 시간에 따라 바뀌는 UI 는 클라이언트에서만). 15초마다 확인해 분이 바뀌면 리렌더.
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  const id = setInterval(cb, 15_000);
  return () => clearInterval(id);
}
const snapshot = () => Math.floor(Date.now() / 60_000);
const serverSnapshot = () => null;

export function useNowMinute(): Date | null {
  const minute = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  return minute == null ? null : new Date(minute * 60_000);
}
