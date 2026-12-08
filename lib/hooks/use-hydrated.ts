"use client";

// 서버 렌더·hydration 중엔 false, 이후 true. 기기 시간대·현재 시각처럼 서버가 알 수 없는 값을
// 쓰는 UI 를 hydration 불일치 없이 클라이언트에서만 그리기 위한 플래그.
import { useSyncExternalStore } from "react";

const noop = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}
