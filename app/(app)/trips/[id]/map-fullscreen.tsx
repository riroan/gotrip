"use client";

// MapView fullscreen Dialog — Map 탭을 대체.
// Plan / Today 탭의 mini-map 확장 버튼, DayItemRow "지도에서 보기" 메뉴
// 모두 이 Dialog 를 띄움. selectedPlaceId 는 부모(trip-detail.tsx) 가 소유.
import * as Dialog from "@radix-ui/react-dialog";
import { keepOpenOnToast } from "@/lib/toast";
import { useBackClose } from "@/lib/hooks/use-back-close";
import { motion, AnimatePresence, useMotionValue, useTransform } from "motion/react";
import { IconButton } from "@/components/ui";
import { LazyMapView } from "./map-view-lazy";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  trip: TripDetail;
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
  initialDayIdx?: number | "all";
};

export function MapFullscreenDialog({
  open,
  onOpenChange,
  trip,
  selectedPlaceId,
  onSelectPlace,
  initialDayIdx,
}: Props) {
  useBackClose(open, () => onOpenChange(false));
  // swipe-down to dismiss — 지도 자체는 panning 이 필요하므로 dialog 전체를 draggable
  // 하게 만들 수 없음. 상단 drag handle 영역에서만 drag y 를 받아 닫기 트리거.
  // y motion value 를 dialog 컨테이너에 적용해 drag 따라 시각적으로 내려감.
  const y = useMotionValue(0);
  // overlay 도 drag 진행도에 따라 살짝 fade — 닫히는 중임을 시각적으로 명확히.
  const overlayOpacity = useTransform(y, [0, 240], [1, 0.4]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed left-0 right-0 bottom-0 z-40 bg-black/80 backdrop-blur-[2px]"
                // 글로벌 헤더 바로 아래 — globals.css --header-h (폰 trip 상세에선 헤더 숨김 → 상태바 높이).
                // transition top: Dynamic Island 동적 변동(라이브 액티비티) 점프 완화.
                style={{
                  top: "var(--header-h)",
                  transition: "top var(--duration-standard) var(--ease-out)",
                  opacity: overlayOpacity,
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild onOpenAutoFocus={(e) => e.preventDefault()} onInteractOutside={keepOpenOnToast}>
              <motion.div
                // 글로벌 header 아래에서 시작 — 사용자 요청으로 header 가시성 유지.
                // top: --header-h — 헤더 실 높이와 일치 (폰 trip 상세에선 상태바 높이).
                className="fixed left-0 right-0 bottom-0 z-50 flex flex-col bg-[var(--color-app)]"
                style={{
                  top: "var(--header-h)",
                  y,
                }}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.18 }}
              >
                <Dialog.Title className="sr-only">전체 지도</Dialog.Title>
                <Dialog.Description className="sr-only">
                  Trip 의 전체 일정이 핀과 동선으로 표시됨. 위 드래그 핸들을
                  아래로 끌어 닫을 수 있음.
                </Dialog.Description>

                {/* 상단 drag handle — 시각적 grabber + swipe-down dismiss 영역.
                    지도 자체는 두 손가락 panning 이라 한 손가락 drag 와 분리.
                    36px 시각, py-2.5 + grabber → 약 24~28px 높이 → 한 손가락 swipe 영역. */}
                <motion.div
                  drag="y"
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.6 }}
                  dragMomentum={false}
                  onDrag={(_, info) => {
                    // 드래그 중엔 negative 로 못 가게 (위로 끌면 0 유지)
                    if (info.offset.y < 0) y.set(0);
                  }}
                  onDragEnd={(_, info) => {
                    // 임계: 100px 이상 끌었거나 빠르게 아래로 던지면 닫기
                    if (info.offset.y > 100 || info.velocity.y > 600) {
                      onOpenChange(false);
                    } else {
                      // 임계 미만이면 spring back
                      y.set(0);
                    }
                  }}
                  className="shrink-0 w-full flex flex-col items-center pt-2.5 pb-2 cursor-grab active:cursor-grabbing select-none touch-none"
                  aria-hidden
                >
                  <span className="block w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                </motion.div>

                {/* 닫기 버튼 — 우상단. dialog 자체가 header 아래부터 시작하므로
                    safe-area top inset 은 불필요, right inset 만 유지. */}
                <div
                  className="absolute top-2 right-3 z-10"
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
                  <LazyMapView
                    trip={trip}
                    selectedPlaceId={selectedPlaceId}
                    onSelectPlace={onSelectPlace}
                    onBackToPlan={() => {
                      // Dialog 안에서 "Plan 으로 돌아가기" = Dialog 닫기
                      // (이미 Plan/Today 탭 안에 있는 상태였음)
                      onOpenChange(false);
                    }}
                    fullscreen
                    initialDayIdx={initialDayIdx}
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
