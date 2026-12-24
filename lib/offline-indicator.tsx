"use client";

import { useEffect, useSyncExternalStore } from "react";
import { CloudOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { onlineManager, useMutationState } from "@tanstack/react-query";
import { UNSENT_FAILED } from "@/lib/hooks/trip-data/core";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";

// 연결 상태(신호가 없거나, 있어도 서버에 안 닿음 — lib/connection)를 구독. 오프라인 전환 시 얇은 띠.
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

  // 여행·홈에선 아래쪽에 얇게 — 위에 띄우면 지하철에 있는 내내 여행 이름과 뒤로·찾기 버튼을 덮었음.
  // 적는 화면(새 여행·편집)은 아래에 저장 버튼이 있어서 위에.
  const home = pathname === "/";
  const top = !autoSaves && !home;
  const from = { y: top ? -40 : 24, opacity: 0 };

  return (
    <AnimatePresence>
      {!online && (
        <motion.div
          key={top ? "top" : "bottom"}
          initial={from}
          animate={{ y: 0, opacity: 1 }}
          exit={from}
          transition={{ type: "spring", damping: 22, stiffness: 320 }}
          className={cn(
            "fixed left-0 right-0",
            top
              ? "top-0 z-50"
              : // 탭 바(56px) 바로 위 — 시트보다 아래 층. 홈은 오른쪽 아래 + 버튼을 비켜서
                autoSaves
                ? "bottom-[calc(env(safe-area-inset-bottom)+56px)] md:bottom-0 z-20 md:z-[29] pointer-events-none"
                : "bottom-[calc(env(safe-area-inset-bottom)+24px)] left-5 right-auto max-w-[calc(100vw-7.5rem)] z-20 pointer-events-none",
          )}
          role="status"
        >
          {/* 노치/Dynamic Island 영역 — 어두운 app 배경 (시간·배터리의 흰 글자가 amber 위에서 안 보였음) */}
          {top && <div aria-hidden className="bg-[var(--color-app)]" style={{ height: "env(safe-area-inset-top)" }} />}
          <div
            className={cn(
              "flex items-center justify-center gap-1.5 text-micro font-semibold px-4",
              top
                ? "bg-[var(--color-amber)] text-[var(--color-app)] py-2"
                : "bg-[color-mix(in_oklab,var(--color-amber)_14%,var(--color-surface))] text-[var(--color-amber)] min-h-7 py-1",
              autoSaves && "border-t border-[color-mix(in_oklab,var(--color-amber)_40%,var(--color-line))]",
              home && "rounded-[var(--radius-pill)] border border-[color-mix(in_oklab,var(--color-amber)_40%,var(--color-line))]",
            )}
          >
            <CloudOff aria-hidden className="w-3.5 h-3.5 shrink-0" />
            {pendingCount > 0
              ? `오프라인 · ${pendingCount}건 대기${home ? " 중" : " — 연결되면 자동 저장"}`
              : autoSaves
                ? "오프라인 · 적은 건 연결되면 자동 저장"
                : home
                  ? "오프라인 · 저장된 여행"
                  : "오프라인 — 이 화면의 저장은 연결된 뒤에 돼"}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
