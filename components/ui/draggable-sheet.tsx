"use client";

// 하단에서 올라오는 시트형 Dialog. 모든 편집 시트(place/booking/checklist/day-item)의 공통 scaffold.
// - 내용 영역은 네이티브 스크롤. 드래그(스와이프-닫기)는 상단 grab 핸들에서만 시작.
// - safe-area-inset-bottom 가산해 홈 인디케이터에 버튼이 안 가려지게.
// - onOpenAutoFocus 차단 — 각 시트가 직접 focus 제어.
import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls } from "motion/react";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: React.ReactNode;
  // 보이는 부제. 비워두고 srDescription 만 주면 a11y 전용으로 들어감.
  description?: React.ReactNode;
  srDescription?: string;
  // dvh 단위. 짧은 폼은 80, 기본 92.
  maxHeightDvh?: number;
  children: React.ReactNode;
};

export function DraggableSheet({
  open,
  onOpenChange,
  title,
  description,
  srDescription,
  maxHeightDvh = 92,
  children,
}: Props) {
  const dragControls = useDragControls();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild onOpenAutoFocus={(e) => e.preventDefault()}>
              <motion.div
                className="fixed z-50 left-0 right-0 bottom-0 flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
                style={{
                  maxHeight: `${maxHeightDvh}dvh`,
                  boxShadow: "var(--shadow-float)",
                }}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 280 }}
                drag="y"
                dragControls={dragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.2 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 600)
                    onOpenChange(false);
                }}
              >
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="shrink-0 flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing touch-none"
                  style={{ touchAction: "none" }}
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                </div>

                <div
                  style={{
                    paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)",
                  }}
                  className="px-5 overflow-y-auto flex-1"
                >
                  <Dialog.Title className="text-[var(--text-title)] font-bold">
                    {title}
                  </Dialog.Title>
                  {description !== undefined ? (
                    <Dialog.Description className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1">
                      {description}
                    </Dialog.Description>
                  ) : srDescription ? (
                    <Dialog.Description className="sr-only">
                      {srDescription}
                    </Dialog.Description>
                  ) : null}
                  {children}
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
