"use client";

// 시트 내용이 맨 위일 때 아무 데나 아래로 끌면 닫힘 (아이폰 기본 시트처럼) — ✕ 는 엄지에서 가장 먼 오른쪽 위라.
// 손가락 이벤트를 직접 봄: 스크롤이 시작되기 전 첫 움직임에서 막아야 iOS 가 고무줄 스크롤로 가져가지 않음.
import { useEffect, useRef } from "react";
import { animate, type MotionValue } from "motion/react";

/** 이만큼 끌거나(px) 빠르게 튕기면(px/ms) 닫음 — 위쪽 손잡이와 같은 정도 */
export function pullCloses(dy: number, velocity: number): boolean {
  return dy > 120 || (dy > 30 && velocity > 0.6);
}

/** 여기서 시작한 끌기는 그 칸의 것 — 글자 고르기·막대·지도·따로 스크롤되는 목록 */
function ownsDrag(target: Element, body: Element): boolean {
  if (target.closest("textarea, select, input[type=range], [data-no-pull], .gm-style")) return true;
  for (let el: Element | null = target; el && el !== body; el = el.parentElement) if (el.scrollTop > 0) return true;
  return false;
}

/** body: 스크롤되는 내용 칸 (창은 한 박자 늦게 붙으므로 ref 가 아니라 붙은 뒤의 요소) */
export function usePullToClose(body: HTMLElement | null, y: MotionValue<number | string>, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!body) return;
    let from: { x: number; y: number } | null = null;
    let pulling = false;
    let trail: { y: number; t: number }[] = []; // 최근 0.1초의 자리 — 튕긴 빠르기
    const start = (e: TouchEvent) => {
      pulling = false;
      const t = e.touches[0];
      trail = [{ y: t.clientY, t: e.timeStamp }];
      from = e.touches.length === 1 && body.scrollTop <= 0 && !ownsDrag(e.target as Element, body) ? { x: t.clientX, y: t.clientY } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const t = e.touches[0];
      const dy = t.clientY - from.y;
      if (!pulling) {
        // 첫 움직임이 아래쪽일 때만 — 위로·옆으로면 평소처럼 스크롤
        if (e.touches.length > 1 || dy <= 0 || dy <= Math.abs(t.clientX - from.x) || !e.cancelable) {
          from = null;
          return;
        }
        // 키보드가 떠 있으면 키보드부터 내림
        const typing = document.activeElement;
        if (typing instanceof HTMLElement && typing.matches("input, textarea") && body.contains(typing)) {
          typing.blur();
          from = null;
          e.preventDefault();
          return;
        }
        pulling = true;
      }
      e.preventDefault();
      trail = [...trail.filter((s) => e.timeStamp - s.t < 100), { y: t.clientY, t: e.timeStamp }];
      y.set(Math.max(0, dy));
    };
    const end = (e: TouchEvent) => {
      if (!pulling || !from) return;
      const last = trail[trail.length - 1];
      const dy = last.y - from.y;
      // 멈췄다가 뗀 건 튕긴 게 아님
      const v = e.timeStamp - last.t > 80 ? 0 : (last.y - trail[0].y) / Math.max(1, e.timeStamp - trail[0].t);
      pulling = false;
      from = null;
      // 닫히면 나가는 움직임이 이어받고, 저장할지 물어보는 중이면 제자리로
      animate(y, 0, { type: "spring", damping: 28, stiffness: 280 });
      if (e.type === "touchend" && pullCloses(dy, v)) latest.current();
    };
    body.addEventListener("touchstart", start, { passive: true });
    body.addEventListener("touchmove", move, { passive: false });
    body.addEventListener("touchend", end);
    body.addEventListener("touchcancel", end);
    return () => {
      body.removeEventListener("touchstart", start);
      body.removeEventListener("touchmove", move);
      body.removeEventListener("touchend", end);
      body.removeEventListener("touchcancel", end);
    };
  }, [body, y]);
}
