"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const enabled = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  process.env.NODE_ENV === "production";

export function ServiceWorkerRegister() {
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled()) return;
    const onLoad = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // 실패해도 앱 기능엔 지장 없음. IndexedDB 캐시만으로도 오프라인 일부 동작.
      });
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  // 라우트 변경 알림. 앱 안 Link 이동은 RSC fetch 라 SW 의 navigate 캐시를 안 거치므로,
  // 지금 보고 있는 페이지 HTML 을 SW 가 따로 받아 두게 한다 (오프라인 콜드 스타트 대비).
  // 로그인 화면 = 로그아웃/세션 만료 → 캐시된 사용자 페이지·API 응답 삭제.
  useEffect(() => {
    if (!enabled() || !pathname) return;
    let cancelled = false;
    navigator.serviceWorker.ready
      .then((reg) => {
        if (cancelled) return;
        reg.active?.postMessage(
          pathname === "/login"
            ? { type: "clear-user-data" }
            : { type: "cache-page", path: pathname },
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
