"use client";

// iOS Safari(홈 화면 앱 포함)는 키보드가 올라와도 layout viewport 가 줄지 않고 visual viewport
// 만 줄어듦 → bottom:0 고정 시트의 저장 버튼·입력칸이 키보드 뒤에 숨음.
// visualViewport 로 키보드가 가린 높이(px)를 구독. 키보드 없으면 0.
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  vv.addEventListener("resize", cb);
  vv.addEventListener("scroll", cb);
  return () => {
    vv.removeEventListener("resize", cb);
    vv.removeEventListener("scroll", cb);
  };
}

function snapshot(): number {
  const vv = window.visualViewport;
  if (!vv) return 0;
  const inset = Math.round(window.innerHeight - (vv.height + vv.offsetTop));
  // 주소창 접힘 등 작은 변화는 무시 — 키보드는 보통 250px 이상
  return inset > 80 ? inset : 0;
}

export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}

// 키보드가 떠 있을 때 시트가 쓸 수 있는 최대 높이(px). 키보드 없으면 null.
function heightSnapshot(): number | null {
  const vv = window.visualViewport;
  if (!vv || snapshot() === 0) return null;
  return Math.round(vv.height);
}

export function useVisualViewportHeight(): number | null {
  return useSyncExternalStore(subscribe, heightSnapshot, () => null);
}
