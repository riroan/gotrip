"use client";

// 한 달 일정의 화면 밖 Day 는 그리지 않고 건너뜀 (globals.css .day-list). 전엔 시트 하나를 여는 데도
// 안 보이는 날까지 전부 다시 계산해서 폰에서 0.5초씩 멈췄음.
import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";

/** 잠깐 모든 날을 진짜 높이로 — 그동안 높이를 새로 기억함 (globals.css 의 data-whole) */
function drawWhole(list: HTMLElement, ms: number) {
  const until = String(performance.now() + ms);
  list.dataset.whole = until;
  window.setTimeout(() => {
    // 그 사이 또 불렸으면 그쪽이 끔
    if (list.dataset.whole === until) delete list.dataset.whole;
  }, ms);
}

/** 그날로 스크롤. 건너뛴 날의 높이가 옛날 값이면 엉뚱한 날에 서므로 다 그려 놓고 감 */
export function scrollToDay(day: HTMLElement | null | undefined, behavior: ScrollBehavior) {
  if (!day) return;
  if (day.parentElement) drawWhole(day.parentElement, behavior === "smooth" ? 1200 : 100);
  day.scrollIntoView({ block: "start", behavior });
}

/**
 * allDays: 오늘보다 한참 뒤의 날까지 그릴 때가 됐는지 — 탭을 열 땐 보이는 날부터 그리고 나머지는 바로 뒤이어 틈틈이.
 * settled: 모든 날의 높이를 한 번씩 재 둔 뒤 — 이때부터 앞쪽 날도 건너뛰어도 화면이 안 튐.
 */
export function useDayListSkipping(allAtOnce: boolean, collapsed: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [allDays, setAllDays] = useState(allAtOnce);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    startTransition(() => setAllDays(true));
  }, []);
  useEffect(() => {
    if (!allDays) return;
    // 뒤쪽 날을 몇 개씩 잠깐 그려 높이를 기억시킴 (contain-intrinsic-height: auto)
    const far = [...(ref.current?.querySelectorAll<HTMLElement>(":scope > [data-far]") ?? [])];
    let shown: HTMLElement[] = [];
    let timer = window.setTimeout(step, 700);
    function step() {
      shown.forEach((el) => (el.style.contentVisibility = ""));
      shown = far.splice(0, 3);
      shown.forEach((el) => (el.style.contentVisibility = "visible"));
      if (shown.length === 0) setSettled(true);
      else timer = window.setTimeout(step, 120);
    }
    return () => window.clearTimeout(timer);
  }, [allDays]);
  // 접거나 펼치면 기억한 높이가 틀려짐 → 그 자리에서 다시 잼
  const measured = useRef(collapsed);
  useLayoutEffect(() => {
    if (measured.current === collapsed) return;
    measured.current = collapsed;
    if (ref.current) drawWhole(ref.current, 100);
  }, [collapsed]);
  return [ref, settled, allDays] as const;
}
