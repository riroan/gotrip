"use client";

// 하단에서 올라오는 시트형 Dialog. 모든 편집 시트(place/booking/checklist/day-item)의 공통 scaffold.
// - 내용 영역은 네이티브 스크롤. 드래그(스와이프-닫기)는 상단 손잡이·제목에서만 시작.
// - safe-area-inset-bottom 가산해 홈 인디케이터에 버튼이 안 가려지게.
// - onOpenAutoFocus 차단 — 각 시트가 직접 focus 제어.
import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { X } from "lucide-react";
import { keepOpenOnToast } from "@/lib/toast";
import { useEffect } from "react";
import { useKeyboardInset, useVisualViewportHeight } from "@/lib/hooks/use-keyboard-inset";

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
  // 키보드가 떠 있으면 시트를 키보드 위로 올리고 높이도 보이는 영역에 맞춤 (iOS).
  const keyboardInset = useKeyboardInset();
  const visibleHeight = useVisualViewportHeight();

  // Esc 로 닫기 — Radix 는 맨 위 레이어만 Esc 를 받는데, 방금 뜬 토스트가 그 맨 위라 시트가 안 닫혔음.
  // 확인 창·메뉴가 떠 있을 땐 그쪽만 닫히게 둠.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return;
      if (document.querySelector("[role=alertdialog], [role=menu], [role=listbox]")) return;
      onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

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
            <Dialog.Content
              asChild
              onOpenAutoFocus={(e) => e.preventDefault()}
              onInteractOutside={keepOpenOnToast}
            >
              <motion.div
                className="on-overlay fixed z-50 left-0 right-0 md:mx-auto md:max-w-xl md:border-x flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
                style={{
                  maxHeight:
                    visibleHeight != null
                      ? `${Math.max(200, visibleHeight - 16)}px`
                      : `${maxHeightDvh}dvh`,
                  bottom: keyboardInset,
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
                {/* 손잡이 + 제목 — 스크롤해도 남아서 ✕ 가 내용과 겹치지 않고, 제목을 끌어내려도 닫힘 */}
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="shrink-0 pt-3 pb-1 px-5 cursor-grab active:cursor-grabbing touch-none"
                  style={{ touchAction: "none" }}
                >
                  <div className="mx-auto mb-2 w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                  <Dialog.Title className="text-title font-bold pr-10">{title}</Dialog.Title>
                </div>
                <Dialog.Close
                  aria-label="닫기"
                  className="pressable tap-target absolute z-20 right-3 top-5 w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)]"
                >
                  <X aria-hidden className="w-5 h-5" />
                </Dialog.Close>

                <div
                  style={{
                    // 키보드가 떠 있으면 홈 인디케이터 여백 불필요
                    paddingBottom:
                      keyboardInset > 0 ? "1rem" : "calc(env(safe-area-inset-bottom) + 2rem)",
                  }}
                  className="px-5 overflow-y-auto flex-1"
                  // 입력칸 포커스 시 시트 스크롤 안에서 보이게 (키보드가 올라오는 애니메이션 후)
                  onFocus={(e) => {
                    const el = e.target as HTMLElement;
                    if (!el.matches("input, textarea, select")) return;
                    setTimeout(() => el.scrollIntoView({ block: "nearest", behavior: "smooth" }), 300);
                  }}
                >
                  {description !== undefined ? (
                    <Dialog.Description className="text-micro text-[var(--color-text-2)]">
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
