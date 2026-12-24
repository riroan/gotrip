"use client";

// iOS Safari(홈 화면 앱 포함)는 키보드가 올라와도 layout viewport 가 줄지 않고 visual viewport
// 만 줄어듦 → bottom:0 고정 시트의 저장 버튼·입력칸이 키보드 뒤에 숨음.
// visualViewport 로 키보드가 가린 높이(px)를 구독. 키보드 없으면 0.
import { useSyncExternalStore } from "react";

// 잰 값은 기억 — React 는 화면을 바꿀 때마다 snapshot 을 다시 부르는데, 그때 innerHeight 를 읽으면
// 한 달치 목록 전체의 배치를 그 자리에서 다시 재서 탭 전환·시트 열기가 버벅였음.
let inset = 0;
let height = 0;

function measure() {
  const vv = window.visualViewport;
  if (!vv) return;
  const hidden = Math.round(window.innerHeight - (vv.height + vv.offsetTop));
  // 주소창 접힘 등 작은 변화는 무시 — 키보드는 보통 250px 이상
  inset = hidden > 80 ? hidden : 0;
  height = Math.round(vv.height);
}

let listeners = 0;
function subscribe(cb: () => void) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  if (listeners++ === 0) {
    vv.addEventListener("resize", measure);
    vv.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    // 글자 칸이 이미 눌린 채(키보드가 떠 있음) 처음 쓰이는 경우만 지금 잼
    if (document.activeElement?.matches("input, textarea")) measure();
    else inset = 0;
  }
  vv.addEventListener("resize", cb);
  vv.addEventListener("scroll", cb);
  return () => {
    if (--listeners === 0) {
      vv.removeEventListener("resize", measure);
      vv.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    }
    vv.removeEventListener("resize", cb);
    vv.removeEventListener("scroll", cb);
  };
}

const snapshot = () => inset;

export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}

// 키보드가 떠 있을 때 시트가 쓸 수 있는 최대 높이(px). 키보드 없으면 null.
const heightSnapshot = () => (inset === 0 ? null : height);

export function useVisualViewportHeight(): number | null {
  return useSyncExternalStore(subscribe, heightSnapshot, () => null);
}
