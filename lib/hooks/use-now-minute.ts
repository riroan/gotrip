"use client";

// 분 단위 "지금". 15초마다 확인해 분이 바뀌면 리렌더.
// 서버 렌더와 hydration 중엔 서버가 이 화면을 만든 시각(RenderedAt) — 양쪽이 같은 값이라 불일치가 없고, 붙은 뒤 기기 시각으로 바뀜.
// RenderedAt 밖에선 null 이라 시간에 따라 바뀌는 UI 는 클라이언트에서만 그려짐.
// (예전엔 Today 도 null 이라, 앱을 켤 때마다 일정이 먼저 보였다가 '다음 일정' 카드가 끼어들며 한참 밀렸음)
import { createContext, useContext, useSyncExternalStore } from "react";

/** 서버가 화면을 만든 시각 (ms) */
export const RenderedAt = createContext<number | null>(null);

function subscribe(cb: () => void) {
  const id = setInterval(cb, 15_000);
  return () => clearInterval(id);
}
const snapshot = () => Math.floor(Date.now() / 60_000);

export function useNowMinute(): Date | null {
  const at = useContext(RenderedAt);
  const minute = useSyncExternalStore(subscribe, snapshot, () => (at == null ? null : Math.floor(at / 60_000)));
  return minute == null ? null : new Date(minute * 60_000);
}
