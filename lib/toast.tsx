"use client";

// Toast: info / success / error + 선택적 action 버튼 (재시도용).
// 모바일 우선 — viewport 는 화면 하단(고정), 인디케이터는 8px 원형 dot + halo glow.
import { useKeyboardInset } from "@/lib/hooks/use-keyboard-inset";
import * as Toast from "@radix-ui/react-toast";
import { createContext, useContext, useState, useCallback, useId, useMemo, useEffect, useRef } from "react";
import { cn } from "./utils";

type Variant = "info" | "success" | "error";

type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastMessage = {
  id: string;
  /** 같은 slot 의 알림은 쌓이지 않고 새것이 자리를 이어받음 */
  slot?: string;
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
      // 누를 것도 없는 지난 알림은 비켜 줌 — 연달아 저장하면 쌓여서 아래 목록을 가렸음
      setItems((cur) => [...cur.filter((t) => (t.action || t.onClose || t.variant === "error") && !(msg.slot && t.slot === msg.slot)), { ...msg, id }]);
    },
    [counter],
  );

  const remove = useCallback((id: string) => {
    setItems((cur) => cur.filter((t) => t.id !== id));
  }, []);

  // 토스트가 뜰 때마다 useToast 를 쓰는 화면이 다시 그려지지 않게
  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* children 은 밖에 — Radix 가 붙자마자 상태를 바꿔서, 안에 두면 React 가 여행 화면 전체를 한 번에
          (손가락에 반응 못 하고) 그렸음 */}
      <Toast.Provider swipeDirection="down" duration={4200}>
        {items.map((t) => (
          <ToastItem key={t.id} t={t} onRemove={() => remove(t.id)} />
        ))}
        {/* 모바일: bottom nav (~88px + safe-area) 위로 띄움 — 토스트가 탭바에 가려지면 안 됨.
            데스크탑(sm+)은 bottom nav 없으므로 24px 만 띄움.
            inset 계산은 inline style 로 (calc + env). md:bottom-6 으로 desktop override. */}
        <ToastViewport />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

// 글자판이 떠 있으면 그 바로 위로 — 경비·체크리스트를 이어서 적는 동안 알림과 '되돌리기' 가 글자판 뒤에 숨었음
function ToastViewport() {
  const keyboard = useKeyboardInset();
  return (
    <Toast.Viewport
      data-gt-toast-viewport=""
      data-keyboard={keyboard > 0 ? "" : undefined}
      style={{ "--keyboard": `${keyboard}px` } as React.CSSProperties}
      className="fixed z-[100] left-4 right-4 bottom-[calc(env(safe-area-inset-bottom)+88px)] md:left-auto md:right-6 md:bottom-6 md:w-[min(380px,calc(100vw-3rem))] flex flex-col gap-2 m-0 list-none outline-none"
    />
  );
}

/** 시트(Dialog.Content)의 onInteractOutside — 시트를 연 채 토스트의 '되돌리기' 를 누르면 시트까지 닫혔음.
 *  터치는 click 뒤에 바깥인지 따지는데, 그땐 토스트가 이미 사라져 Radix 가 '바깥을 눌렀다' 로 봄. */
export function keepOpenOnToast(e: Event & { detail: { originalEvent: Event } }) {
  if ((e.detail.originalEvent.target as HTMLElement | null)?.closest?.("[data-gt-toast]")) e.preventDefault();
}

function ToastItem({ t, onRemove }: { t: ToastMessage; onRemove: () => void }) {
  const fallbackDuration = t.action ? 7000 : 3500;
  const duration = t.duration ?? fallbackDuration;
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(duration / 1000));

  // 닫기는 한 번만 (시간 만료·스와이프·액션 클릭 중 먼저 오는 것).
  // onRemove 는 부모가 매 렌더 새로 만듦 → ref 로 최신 값을 읽어 close 를 안정화
  // (안 그러면 새 토스트가 뜰 때마다 기존 토스트 타이머가 처음부터 다시 시작).
  const closedRef = useRef(false);
  const latest = useRef({ onClose: t.onClose, onRemove });
  useEffect(() => {
    latest.current = { onClose: t.onClose, onRemove };
  });
  const close = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    latest.current.onClose?.();
    latest.current.onRemove();
    // 포커스된 토스트(액션 버튼 클릭 등)가 닫히면 Radix 가 포커스를 viewport 로 옮김 → 해제.
    setTimeout(() => {
      const el = document.activeElement as HTMLElement | null;
      if (el?.closest("[data-gt-toast-viewport]")) el.blur();
    }, 0);
  }, []);

  // 자동 닫힘은 자체 타이머로. Radix 의 duration 은 viewport 에 포인터가 머물렀다고 판단하면
  // 일시정지하는데, 터치로 "되돌리기" 를 누른 뒤엔 재개 신호가 오지 않아 이후 토스트가 영영
  // 안 닫혔음 → "되돌리기" 토스트의 삭제 커밋(onClose)이 실행되지 않던 버그.
  useEffect(() => {
    const id = setTimeout(close, duration);
    return () => clearTimeout(id);
  }, [close, duration]);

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
      data-gt-toast=""
      duration={Infinity}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      className={cn(
        // on-overlay: 시트·메뉴처럼 어두운 오버레이 위 보조 글자를 밝게 (대비 4.5:1)
        "gt-toast on-overlay rounded-[var(--radius-lg)] border px-3.5 py-3 flex items-center gap-3",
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
        <Toast.Title className="text-body-s font-semibold leading-tight">
          {t.title}
        </Toast.Title>
        {t.description && (
          <Toast.Description className="text-caption text-[var(--color-text-2)] mt-1 leading-relaxed">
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
              "pressable shrink-0 text-caption font-semibold px-1.5 h-8 rounded-[var(--radius-sm)]",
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
            className="shrink-0 text-micro font-mono tabular-nums tracking-wider text-[var(--color-text-3)]"
          >
            {secondsLeft}s
          </span>
        )
      )}
    </Toast.Root>
  );
}
