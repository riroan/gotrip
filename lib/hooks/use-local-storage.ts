"use client";

// localStorage 문자열 값을 React 외부 저장소로 구독 (useSyncExternalStore).
// - 서버 렌더에서는 SSR_SENTINEL → 호출자가 "아직 모름" 과 "값 없음(null)" 을 구분 가능.
// - 같은 탭의 다른 컴포넌트에도 즉시 반영 (자체 listener) + 다른 탭은 storage 이벤트.
// - 프라이빗 모드 등 localStorage 실패 시 메모리 fallback 으로 세션 동안은 동작.
import { useCallback, useSyncExternalStore } from "react";

export const SSR_SENTINEL = "__ssr__";

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** 렌더 때 값이 아니라 지금 저장된 값 — 기다렸다가 저장하는 콜백에서 */
export function readLocalStorageString(key: string): string | null {
  return read(key);
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export function useLocalStorageString(
  key: string,
): [value: string | null, set: (v: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => SSR_SENTINEL,
  );
  const set = useCallback(
    (v: string) => {
      memory.set(key, v);
      try {
        localStorage.setItem(key, v);
      } catch {
        /* 메모리 fallback 만 */
      }
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set];
}
