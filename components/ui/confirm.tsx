"use client";

// 네이티브 confirm() 대체.
// - useConfirm() 훅으로 프라미스 기반 호출 (state 관리 없이 사용)
// - 위험도(tone)에 따라 버튼 컬러 자동
// - Radix AlertDialog 위에 motion 얹어 부드러운 scale-in
import * as Alert from "@radix-ui/react-alert-dialog";
import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { useBackClose } from "@/lib/hooks/use-back-close";
import { Button } from "./button";

type Tone = "danger" | "warn" | "neutral";

type ConfirmRequest = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
};

/** true 확인 · false 취소 버튼 · null Esc 로 물러남 (취소와 다르게 다룰 때만 구별) */
type Ctx = (req: ConfirmRequest) => Promise<boolean | null>;

const ConfirmContext = createContext<Ctx | null>(null);

export function useConfirm(): Ctx {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm 은 <ConfirmProvider> 안에서만");
  return ctx;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [req, setReq] = useState<ConfirmRequest | null>(null);
  const resolver = useRef<((v: boolean | null) => void) | null>(null);

  const confirm = useCallback<Ctx>((r) => {
    setReq(r);
    setOpen(true);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (result: boolean | null) => {
    setOpen(false);
    const r = resolver.current;
    resolver.current = null;
    // 애니메이션 끝난 뒤 resolve (overlay exit 안 끊기게)
    setTimeout(() => r?.(result), 50);
  };

  useBackClose(open, () => close(null));

  const tone = req?.tone ?? "neutral";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <Alert.Root open={open} onOpenChange={(v) => !v && close(null)}>
        <AnimatePresence>
          {open && req && (
            <Alert.Portal forceMount>
              <Alert.Overlay asChild>
                <motion.div
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                />
              </Alert.Overlay>
              <Alert.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{
                    duration: 0.18,
                    ease: [0.2, 0.8, 0.2, 1],
                  }}
                  className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50
                             w-[min(360px,calc(100vw-2rem))] p-5
                             on-overlay rounded-[var(--radius-xl)] bg-[var(--color-overlay)]
                             border border-[var(--color-line-2)]"
                  style={{ boxShadow: "var(--shadow-float)" }}
                >
                  <div className="flex gap-3 mb-4">
                    <ToneIcon tone={tone} />
                    <div className="flex-1 min-w-0">
                      <Alert.Title className="text-title font-bold leading-snug">
                        {req.title}
                      </Alert.Title>
                      {req.description && (
                        <Alert.Description className="text-body-s text-[var(--color-text-2)] leading-relaxed mt-1.5">
                          {req.description}
                        </Alert.Description>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end">
                    <Alert.Cancel asChild>
                      <Button variant="tonal" size="md" onClick={() => close(false)}>
                        {req.cancelLabel ?? "취소"}
                      </Button>
                    </Alert.Cancel>
                    <Alert.Action asChild>
                      <Button
                        variant={tone === "danger" ? "danger" : "primary"}
                        size="md"
                        onClick={() => close(true)}
                      >
                        {req.confirmLabel ?? "확인"}
                      </Button>
                    </Alert.Action>
                  </div>
                </motion.div>
              </Alert.Content>
            </Alert.Portal>
          )}
        </AnimatePresence>
      </Alert.Root>
    </ConfirmContext.Provider>
  );
}

function ToneIcon({ tone }: { tone: Tone }) {
  const color =
    tone === "danger"
      ? "var(--color-danger)"
      : tone === "warn"
        ? "var(--color-warn)"
        : "var(--color-text-3)";
  const bg = `color-mix(in oklab, ${color} 14%, transparent)`;

  return (
    <span
      className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center"
      style={{ background: bg, color }}
      aria-hidden
    >
      {tone === "danger" ? (
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
          <path
            d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : tone === "warn" ? (
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
          <path
            d="M12 9v4m0 4h.01M4.93 19h14.14a2 2 0 0 0 1.73-3l-7.07-12a2 2 0 0 0-3.46 0l-7.07 12a2 2 0 0 0 1.73 3z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
          <path d="M12 8v4m0 4h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
