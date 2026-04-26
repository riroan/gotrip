"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

// navigator.onLine 을 구독. 오프라인 전환 시 상단 얇은 배너.
// 쓰기 mutation 은 TanStack Query 가 네트워크 실패로 onError → 토스트 띄움.
// 이 배너는 "지금 왜 실패하는지" 사전에 알려주는 역할.
export function OfflineIndicator() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return (
    <AnimatePresence>
      {!online && (
        <motion.div
          key="offline"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ type: "spring", damping: 22, stiffness: 320 }}
          // status-bar-style: black-translucent 라 컨텐츠가 status bar 아래까지 들어옴.
          // status bar 영역(노치/Dynamic Island)은 어두운 app 배경으로 두고 — 시간/배터리
          // 흰 글리프 가독성 확보 — 본문 띠만 amber. 이전엔 amber 가 노치까지 덮어
          // 시간 텍스트가 amber 위 흰색이 되어 대비 부족.
          className="fixed top-0 left-0 right-0 z-50"
          role="status"
        >
          {/* 노치/Dynamic Island 영역 — 어두운 app 배경. env=0 이면 0px (데스크탑 영향 없음). */}
          <div
            aria-hidden
            className="bg-[var(--color-app)]"
            style={{ height: "env(safe-area-inset-top)" }}
          />
          {/* 본문 띠 — amber + dark text. font-semibold + 더 두꺼운 띠로 가독성 ↑. */}
          <div className="bg-[color:var(--color-amber)] text-[color:var(--color-app)] text-center text-xs font-bold py-2 px-4 tracking-wide">
            오프라인 — 마지막 캐시 표시 중 · 저장은 온라인 시 재시도
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
