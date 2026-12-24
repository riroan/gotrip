"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { onlineManager, useMutationState } from "@tanstack/react-query";
import { UNSENT_FAILED } from "@/lib/hooks/trip-data/core";
import { useToast } from "@/lib/toast";
import { usePathname } from "next/navigation";

// 연결 상태(신호가 없거나, 있어도 서버에 안 닿음 — lib/connection)를 구독. 오프라인 전환 시 상단 얇은 배너.
// 쓰기 mutation 은 오프라인이면 pause → IndexedDB 에 보관 → 온라인 복귀 시 자동 전송.
// 이 배너는 "지금 저장이 대기 중" 임을 알려주는 역할.
export function OfflineIndicator() {
  // 서버 렌더에선 온라인으로 가정.
  const online = useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
    () => true,
  );
  // 오프라인 대기 중인 저장 건수 (앱 재시작 후 복원된 것 포함).
  const pendingCount = useMutationState({
    filters: { status: "pending" },
  }).length;
  const { show } = useToast();
  useEffect(() => {
    const on = () =>
      show({ variant: "error", title: "오프라인에서 적은 것 하나를 저장 못 했어", description: "그 사이 지워졌거나 바뀐 항목일 수 있어 — 빠진 게 없는지 봐 줘" });
    window.addEventListener(UNSENT_FAILED, on);
    return () => window.removeEventListener(UNSENT_FAILED, on);
  }, [show]);
  // 여행 화면(일정·경비·준비물…)만 오프라인 기록이 대기열로 자동 저장됨. 여행 편집·새 여행·설정·로그인은
  // 서버에 바로 보내야 해서 '자동 저장'이라고 하면 오해 → 그 화면에선 연결 후 다시 하라고.
  const pathname = usePathname() ?? "";
  const autoSaves = /^\/trips\/\d+\/?$/.test(pathname);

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
            {pendingCount > 0
              ? `오프라인 — 변경 ${pendingCount}건 대기 · 연결되면 자동 저장`
              : autoSaves
                ? "오프라인 — 저장된 일정 표시 중 · 변경은 연결되면 자동 저장"
                : pathname === "/"
                  ? "오프라인 — 저장된 여행 표시 중"
                  : "오프라인 — 이 화면의 저장은 연결된 뒤에 돼"}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
