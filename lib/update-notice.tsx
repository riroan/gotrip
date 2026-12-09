"use client";

// 새 배포 안내 — 홈 화면 앱(PWA)은 백그라운드에 오래 살아 있어 배포 후에도 예전 JS 로 돌아감.
// 앱으로 돌아올 때(visibilitychange)와 30분마다 /api/version 의 빌드 ID 를 내 번들의 것과 비교,
// 다르면 "새 버전이 있어 · 새로고침" 토스트 (세션당 한 번).
import { useEffect, useRef } from "react";
import { useToast } from "@/lib/toast";

const MY_BUILD = process.env.APP_BUILD_ID ?? null;
const INTERVAL_MS = 30 * 60_000;

export function UpdateNotice() {
  const { show } = useToast();
  const shown = useRef(false);

  useEffect(() => {
    if (!MY_BUILD || process.env.NODE_ENV !== "production") return;
    let last = 0;
    const check = async () => {
      if (shown.current || document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - last < 60_000) return; // 연속 복귀 시 과호출 방지
      last = Date.now();
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { build } = (await res.json()) as { build: string | null };
        if (build && build !== MY_BUILD && !shown.current) {
          shown.current = true;
          show({
            variant: "info",
            title: "새 버전이 있어",
            description: "새로고침하면 최신 기능으로 바뀌어",
            duration: 60_000,
            action: { label: "새로고침", onClick: () => window.location.reload() },
          });
        }
      } catch {
        /* 오프라인 등 — 다음 기회에 */
      }
    };
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(check, INTERVAL_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, [show]);

  return null;
}
