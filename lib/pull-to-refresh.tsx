"use client";

// iOS 홈 화면 앱(standalone)에는 새로고침 버튼도, Safari 의 당겨서 새로고침도 없다.
// 1) 페이지 최상단에서 아래로 당기면 새로고침 (TanStack 쿼리 refetch + 서버 컴포넌트 refresh)
// 2) 백그라운드에서 일정 시간 지나 복귀하면 서버 컴포넌트 자동 refresh
//    (클라이언트 쿼리는 query-client 의 refetchOnWindowFocus 가 담당)
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { haptic } from "@/lib/haptic";

const THRESHOLD = 64; // 이만큼(감쇠 후 px) 당기면 새로고침
const MAX_PULL = 96;
const RESUME_REFRESH_MS = 60_000;

// 당기기 제스처를 시작하면 안 되는 영역:
// - 지도(.gm-style): 지도 팬과 충돌
// - 다이얼로그/시트, 드래그 grip·칩(data-no-swipe), 명시적 opt-out(data-no-ptr)
const EXCLUDE =
  '.gm-style, [role="dialog"], [role="alertdialog"], [role="menu"], [data-no-swipe], [data-no-ptr], input, textarea, select';

export function PullToRefresh() {
  const qc = useQueryClient();
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [routerPending, startTransition] = useTransition();
  const busyRef = useRef(false);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    let tracking = false;
    let startX = 0;
    let startY = 0;
    let current = 0;

    const reset = () => {
      tracking = false;
      current = 0;
      setPull(0);
    };

    const onStart = (e: TouchEvent) => {
      if (busyRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 0) return;
      // Radix 다이얼로그가 열려 있으면 body 스크롤 잠금 속성이 붙는다.
      if (document.body.hasAttribute("data-scroll-locked")) return;
      const target = e.target as Element | null;
      if (target?.closest(EXCLUDE)) return;
      tracking = true;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      // 위로 밀거나(스크롤), 가로 제스처(swipe row 등)면 포기.
      if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0) {
        reset();
        return;
      }
      // 고무줄 감쇠 — 손가락 이동의 절반, 상한 MAX_PULL.
      current = Math.min(MAX_PULL, dy * 0.5);
      setPull(current);
    };

    const onEnd = () => {
      if (!tracking) return;
      const shouldRefresh = current >= THRESHOLD;
      reset();
      if (shouldRefresh) void refresh();
    };

    const refresh = async () => {
      busyRef.current = true;
      setRefreshing(true);
      haptic();
      startTransition(() => router.refresh());
      try {
        await Promise.all([
          qc.refetchQueries({ type: "active" }),
          // 스피너가 깜빡이고 사라지지 않게 최소 표시 시간.
          new Promise((r) => setTimeout(r, 450)),
        ]);
      } finally {
        busyRef.current = false;
        setRefreshing(false);
      }
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", reset, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", reset);
    };
  }, [qc, router]);

  // 백그라운드 복귀 시 서버 컴포넌트(홈 여행 목록 등) 갱신.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > RESUME_REFRESH_MS) {
        hiddenAt = 0;
        if (navigator.onLine) startTransition(() => router.refresh());
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  const spinning = refreshing || routerPending;
  const visible = pull > 0 || refreshing;
  if (!visible) return null;

  const progress = Math.min(1, pull / THRESHOLD);
  const offset = refreshing ? THRESHOLD * 0.75 : pull * 0.75;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed left-0 right-0 z-20 flex justify-center"
      style={{
        // 글로벌 헤더(실 높이 max(56px, env+44px)) 바로 아래에서 내려옴.
        top: "max(56px, calc(env(safe-area-inset-top) + 2.75rem))",
        transform: `translateY(${offset - 40}px)`,
        transition: pull > 0 && !refreshing ? "none" : "transform 200ms ease-out",
      }}
    >
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--color-overlay)] border border-[var(--color-line-2)] text-[var(--color-cyan)]"
        style={{ boxShadow: "var(--shadow-float)", opacity: refreshing ? 1 : progress }}
      >
        <span className="sr-only">{spinning ? "새로고침 중" : "당겨서 새로고침"}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={spinning ? "w-4 h-4 animate-spin" : "w-4 h-4"}
          style={spinning ? undefined : { transform: `rotate(${progress * 270}deg)` }}
          aria-hidden
        >
          <path
            d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
