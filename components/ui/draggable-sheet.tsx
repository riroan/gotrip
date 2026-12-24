"use client";

// 하단에서 올라오는 시트형 Dialog. 모든 편집 시트(place/booking/checklist/day-item)의 공통 scaffold.
// - 내용 영역은 네이티브 스크롤. 끌어내려 닫기는 상단 손잡이·제목, 그리고 내용이 맨 위일 때 아무 데서나 (usePullToClose).
// - safe-area-inset-bottom 가산해 홈 인디케이터에 버튼이 안 가려지게.
// - onOpenAutoFocus 차단 — 각 시트가 직접 focus 제어.
import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls, useMotionValue } from "motion/react";
import { X } from "lucide-react";
import { keepOpenOnToast } from "@/lib/toast";
import { useEffect, useRef, useState } from "react";
import { useConfirm } from "./confirm";
import { useBackClose } from "@/lib/hooks/use-back-close";
import { usePullToClose } from "@/lib/hooks/use-pull-to-close";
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
  /** 내용이 짧아도 끝까지 채움 — 찾기처럼 결과 수가 바뀌는 시트에서 입력칸이 오르내리지 않게 */
  tall?: boolean;
  /** 지금 칸에 적힌 것 (JSON.stringify([...])). 열 때와 달라진 채 ✕·끌어내리기로 닫으면 저장할지 물어봄.
   *  시트 안 폼을 그대로 제출하므로 폼의 저장이 곧 저장. 부모가 직접 닫는 건(저장 뒤) 묻지 않음. */
  draft?: string;
  /** 바뀌면 지금 칸을 새 기준으로 — 앱이 칸을 채운 것(복제)을 고친 걸로 세지 않게 */
  draftKey?: string;
  /** 연 순간부터 저장 안 된 게 들어 있음 (적다 만 걸 이어서 염) */
  unsaved?: boolean;
  /** 저장이 나가는 중 — 묻지 않고 닫음 (또 저장하면 두 개가 됨) */
  busy?: boolean;
  children: React.ReactNode;
};

export function DraggableSheet({
  open,
  onOpenChange,
  title,
  description,
  srDescription,
  maxHeightDvh = 92,
  tall,
  draft,
  draftKey,
  unsaved,
  busy,
  children,
}: Props) {
  const confirm = useConfirm();
  const [base, setBase] = useState<string | undefined>(draft);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setBase(draft);
  }
  const [prevKey, setPrevKey] = useState(draftKey);
  if (draftKey !== prevKey) {
    setPrevKey(draftKey);
    setBase(draft);
  }
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  // draft 를 못 주는 폼(시트 안에서 바뀌는 화면) — form 에 data-keep 을 달면 글자를 친 뒤로는 물어봄
  const typedForm = useRef<HTMLFormElement | null>(null);
  const asking = useRef(false);
  const requestClose = async () => {
    if (asking.current) return;
    const dirty = unsaved || (draft !== undefined && draft !== base) || !!typedForm.current?.isConnected;
    if (!dirty || busy) return onOpenChange(false);
    asking.current = true;
    const ok = await confirm({ title: "적은 걸 저장할까?", description: "아직 저장 안 한 게 있어.", confirmLabel: "저장", cancelLabel: "저장 안 함" });
    asking.current = false;
    if (ok === null) return; // Esc — 계속 쓰기
    if (!ok) {
      typedForm.current = null;
      return onOpenChange(false);
    }
    (typedForm.current?.isConnected ? typedForm.current : body?.querySelector("form"))?.requestSubmit();
  };
  useBackClose(open, () => void requestClose());
  const closeRef = useRef(requestClose);
  useEffect(() => {
    closeRef.current = requestClose;
  });

  const dragControls = useDragControls();
  const y = useMotionValue<number | string>(0);
  usePullToClose(body, y, () => void requestClose());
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
      void closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={(v) => (v ? onOpenChange(true) : void requestClose())}>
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
                className="on-overlay fixed z-50 left-0 right-0 pl-safe pr-safe md:mx-auto md:max-w-xl md:border-x flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
                style={{
                  maxHeight:
                    visibleHeight != null
                      ? `${Math.max(200, visibleHeight - 16)}px`
                      : `${maxHeightDvh}dvh`,
                  height: tall ? `${maxHeightDvh}dvh` : undefined,
                  bottom: keyboardInset,
                  y,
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
                    void requestClose();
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
                  className="pressable tap-target absolute z-20 right-[calc(env(safe-area-inset-right)+0.75rem)] top-5 w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)]"
                >
                  <X aria-hidden className="w-5 h-5" />
                </Dialog.Close>

                <div
                  ref={setBody}
                  onInput={(e) => {
                    const form = (e.target as HTMLElement).closest<HTMLFormElement>("form[data-keep]");
                    if (form) typedForm.current = form;
                  }}
                  style={
                    {
                      // 아래 여백 — 홈 막대 바로 위까지. 키보드가 떠 있으면 홈 막대 여백 불필요. 바닥에 붙는 버튼 줄(.sheet-footer)도 이 값을 씀
                      "--sheet-pad": keyboardInset > 0 ? "0.75rem" : "max(calc(env(safe-area-inset-bottom) + 0.5rem), 1.25rem)",
                      paddingBottom: "var(--sheet-pad)",
                    } as React.CSSProperties
                  }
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
