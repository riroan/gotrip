"use client";

// Toast: info / success / error + 선택적 action 버튼 (재시도용).
// 모바일 우선 — viewport 는 화면 하단(고정), 인디케이터는 8px 원형 dot + halo glow.
import * as Toast from "@radix-ui/react-toast";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useId,
  useEffect,
} from "react";
import { cn } from "./utils";

type Variant = "info" | "success" | "error";

type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastMessage = {
  id: string;
  title: string;
  description?: string;
  variant: Variant;
  action?: ToastAction;
  duration?: number;
  // 토스트가 닫힐 때(시간 만료·스와이프·액션 클릭 모두) 1회 호출. 액션 onClick 이 먼저 실행됨.
  // "실행 취소" 패턴: 닫힐 때 실제 작업을 커밋하고, 액션에서 취소 플래그를 세움.
  onClose?: () => void;
};

type ToastContextValue = {
  show: (msg: Omit<ToastMessage, "id">) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast는 <ToastProvider> 안에서만 사용 가능");
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastMessage[]>([]);
  const counter = useId();

  const show = useCallback<ToastContextValue["show"]>(
    (msg) => {
      const id = `${counter}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((cur) => [...cur, { ...msg, id }]);
    },
    [counter],
  );

  const remove = useCallback((id: string) => {
    setItems((cur) => cur.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      <Toast.Provider swipeDirection="down" duration={4200}>
        {children}
        {items.map((t) => (
          <ToastItem key={t.id} t={t} onRemove={() => remove(t.id)} />
        ))}
        {/* 모바일: bottom nav (~88px + safe-area) 위로 띄움 — 토스트가 탭바에 가려지면 안 됨.
            데스크탑(sm+)은 bottom nav 없으므로 24px 만 띄움.
            inset 계산은 inline style 로 (calc + env). sm:bottom-6 으로 desktop override. */}
        <Toast.Viewport
          data-gt-toast-viewport=""
          className="fixed z-[100] left-4 right-4 bottom-[calc(env(safe-area-inset-bottom)+88px)] sm:left-auto sm:right-6 sm:bottom-6 sm:w-[min(380px,calc(100vw-3rem))] flex flex-col gap-2 m-0 list-none outline-none"
        />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

function ToastItem({ t, onRemove }: { t: ToastMessage; onRemove: () => void }) {
  const fallbackDuration = t.action ? 7000 : 3500;
  const duration = t.duration ?? fallbackDuration;
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(duration / 1000));

  useEffect(() => {
    if (t.action) return; // 액션 버튼이 있으면 카운터 대신 버튼이 자리를 차지
    const start = Date.now();
    const tick = () => {
      const left = Math.max(0, Math.ceil((duration - (Date.now() - start)) / 1000));
      setSecondsLeft(left);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [duration, t.action]);

  const dotColor =
    t.variant === "error"
      ? "var(--color-danger)"
      : t.variant === "success"
        ? "var(--color-ok)"
        : "var(--color-text-3)";
  const haloColor =
    t.variant === "error"
      ? "rgba(255,122,153,.18)"
      : t.variant === "success"
        ? "rgba(109,211,155,.18)"
        : "rgba(138,147,168,.18)";

  return (
    <Toast.Root
      duration={duration}
      onOpenChange={(open) => {
        if (!open) {
          t.onClose?.();
          onRemove();
          // 포커스된 토스트(액션 버튼 클릭 등)가 닫히면 Radix 가 포커스를 viewport 로 옮기는데,
          // viewport 에 포커스가 있는 동안엔 모든 토스트 타이머가 일시정지 → 이후 "되돌리기"
          // 토스트가 닫히지 않아 삭제 커밋도 안 되던 문제. 닫힌 직후 viewport 포커스 해제.
          setTimeout(() => {
            const el = document.activeElement as HTMLElement | null;
            if (el?.closest("[data-gt-toast-viewport]")) el.blur();
          }, 0);
        }
      }}
      className={cn(
        "gt-toast rounded-[var(--radius-lg)] border px-3.5 py-3 flex items-center gap-3",
        "shadow-[var(--shadow-3)]",
        t.variant === "error"
          ? "bg-[var(--color-overlay)] border-[color-mix(in_oklab,var(--color-danger)_38%,var(--color-line-2))]"
          : "bg-[var(--color-overlay)] border-[var(--color-line-2)]",
      )}
    >
      {/* 인디케이터 — 8px circular dot + halo */}
      <span
        aria-hidden
        className="w-2 h-2 rounded-full shrink-0"
        style={{ background: dotColor, boxShadow: `0 0 0 4px ${haloColor}` }}
      />
      <div className="flex-1 min-w-0">
        <Toast.Title className="text-[var(--text-body-s)] font-semibold leading-tight">
          {t.title}
        </Toast.Title>
        {t.description && (
          <Toast.Description className="text-[var(--text-caption)] text-[var(--color-text-3)] mt-1 leading-relaxed">
            {t.description}
          </Toast.Description>
        )}
      </div>
      {t.action ? (
        <Toast.Action altText={t.action.label} asChild>
          <button
            type="button"
            onClick={t.action.onClick}
            className={cn(
              "pressable shrink-0 text-[var(--text-caption)] font-semibold px-1.5 h-8 rounded-[var(--radius-sm)]",
              "hover:bg-[var(--color-elevated)]",
              t.variant === "error"
                ? "text-[var(--color-danger)]"
                : "text-[var(--color-cyan)]",
            )}
          >
            {t.action.label}
          </button>
        </Toast.Action>
      ) : (
        secondsLeft > 0 && (
          <span
            aria-hidden
            className="shrink-0 text-[var(--text-micro)] font-mono tabular-nums tracking-wider text-[var(--color-text-4)]"
          >
            {secondsLeft}s
          </span>
        )
      )}
    </Toast.Root>
  );
}
