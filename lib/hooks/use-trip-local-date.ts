"use client";

// 여행지 기준 오늘 날짜(YYYY-MM-DD) — 날짜가 바뀔 때만 리렌더.
// iOS 홈 화면 앱은 밤새 백그라운드에 살아 있다가 아침에 그대로 복귀하는데, 데이터가 안 바뀌면
// 여행 화면이 다시 그려지지 않아 Today 가 '어제' 에 머물렀음 → 15초마다·화면 복귀 때 확인.
import { dateFormat } from "@/lib/intl";
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  const id = setInterval(cb, 15_000);
  document.addEventListener("visibilitychange", cb);
  window.addEventListener("focus", cb);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", cb);
    window.removeEventListener("focus", cb);
  };
}

export function localDateIn(timezone: string, at = new Date()): string {
  try {
    return dateFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

export function useTripLocalDate(timezone: string): string {
  // 느린 망에선 서비스워커가 어젯밤 저장본을 줌 — 이어 붙일 땐 그 화면의 날짜로, 붙은 다음 오늘로.
  // 전엔 글자가 달라 React 가 화면을 통째로 버리고 다시 그렸음.
  const drawn = () => {
    const at = typeof document === "undefined" ? 0 : Number(document.body.dataset.renderedAt);
    return localDateIn(timezone, at ? new Date(at) : undefined);
  };
  return useSyncExternalStore(subscribe, () => localDateIn(timezone), drawn);
}
