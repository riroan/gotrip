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
          className="fixed top-0 left-0 right-0 z-50 bg-[color:var(--color-accent-amber)] text-[color:var(--color-bg)] text-center text-xs font-bold py-1.5 tracking-wide"
          role="status"
        >
          오프라인 — 마지막 캐시 표시 중 · 저장은 온라인 시 재시도
        </motion.div>
      )}
    </AnimatePresence>
  );
}
