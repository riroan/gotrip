"use client";

// MapView fullscreen Dialog — Map 탭을 대체.
// Plan / Today 탭의 mini-map 확장 버튼, DayItemRow "지도에서 보기" 메뉴
// 모두 이 Dialog 를 띄움. selectedPlaceId 는 부모(trip-detail.tsx) 가 소유.
import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence } from "motion/react";
import dynamic from "next/dynamic";
import { IconButton } from "@/components/ui";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[var(--color-surface)] flex items-center justify-center text-[var(--text-caption)] text-[var(--color-text-3)]">
      지도 로딩 중…
    </div>
  ),
});

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  trip: TripDetail;
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
};

export function MapFullscreenDialog({
  open,
  onOpenChange,
  trip,
  selectedPlaceId,
  onSelectPlace,
}: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed left-0 right-0 bottom-0 z-40 bg-black/80 backdrop-blur-[2px]"
                style={{ top: "calc(env(safe-area-inset-top) + 2.75rem)" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild onOpenAutoFocus={(e) => e.preventDefault()}>
              <motion.div
                // 글로벌 header (sticky top-0, env(safe) + 2.75rem 높이) 아래에서 시작.
                // 이전엔 inset-0 으로 header 까지 덮었으나, 사용자 요청에 따라 header 가시성 유지.
                className="fixed left-0 right-0 bottom-0 z-50 flex flex-col bg-[var(--color-app)]"
                style={{ top: "calc(env(safe-area-inset-top) + 2.75rem)" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <Dialog.Title className="sr-only">전체 지도</Dialog.Title>
                <Dialog.Description className="sr-only">
                  Trip 의 전체 일정이 핀과 동선으로 표시됨.
                </Dialog.Description>

                {/* 닫기 버튼 — 우상단. dialog 자체가 header 아래부터 시작하므로
                    safe-area top inset 은 불필요, right inset 만 유지. */}
                <div
                  className="absolute top-3 right-3 z-10"
                  style={{
                    right: "calc(env(safe-area-inset-right) + 12px)",
                  }}
                >
                  <Dialog.Close asChild>
                    <IconButton label="지도 닫기" size="md">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="w-5 h-5"
                        aria-hidden
                      >
                        <path
                          d="M18 6 6 18M6 6l12 12"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                        />
                      </svg>
                    </IconButton>
                  </Dialog.Close>
                </div>

                <div className="flex-1 min-h-0">
                  <MapView
                    trip={trip}
                    selectedPlaceId={selectedPlaceId}
                    onSelectPlace={onSelectPlace}
                    onBackToPlan={() => {
                      // Dialog 안에서 "Plan 으로 돌아가기" = Dialog 닫기
                      // (이미 Plan/Today 탭 안에 있는 상태였음)
                      onOpenChange(false);
                    }}
                    fullscreen
                  />
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
