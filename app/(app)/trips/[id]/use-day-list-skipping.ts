"use client";

// 한 달 일정의 화면 밖 Day 는 그리지 않고 건너뜀 (globals.css .day-list). 전엔 시트 하나를 여는 데도
// 안 보이는 날까지 전부 다시 계산해서 폰에서 0.5초씩 멈췄음.
import { startTransition, useEffect, useRef, useState } from "react";

/**
 * allDays: 오늘보다 한참 뒤의 날까지 그릴 때가 됐는지 — 탭을 열 땐 보이는 날부터 그리고 나머지는 바로 뒤이어 틈틈이.
 * settled: 모든 날의 높이를 한 번씩 재 둔 뒤 — 이때부터 앞쪽 날도 건너뛰어도 화면이 안 튐.
 */
export function useDayListSkipping(allAtOnce: boolean) {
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
  return [ref, settled, allDays] as const;
}
