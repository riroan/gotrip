"use client";

// Toast: info / success / error + 선택적 action 버튼 (재시도용).
import * as Toast from "@radix-ui/react-toast";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useId,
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
      <Toast.Provider swipeDirection="right" duration={4200}>
        {children}
        {items.map((t) => (
          <Toast.Root
            key={t.id}
            duration={t.duration ?? (t.action ? 7000 : 3500)}
            onOpenChange={(open) => {
              if (!open) remove(t.id);
            }}
            className={cn(
              "rounded-[var(--radius-md)] border px-4 py-3 flex items-start gap-3",
              "shadow-[var(--shadow-float)]",
              "data-[state=open]:animate-in data-[state=open]:slide-in-from-right",
              "data-[state=closed]:animate-out data-[state=closed]:fade-out",
              t.variant === "error" &&
                "bg-[color-mix(in_oklab,var(--color-danger)_10%,var(--color-overlay))] border-[color-mix(in_oklab,var(--color-danger)_38%,transparent)]",
              t.variant === "success" &&
                "bg-[color-mix(in_oklab,var(--color-ok)_10%,var(--color-overlay))] border-[color-mix(in_oklab,var(--color-ok)_38%,transparent)]",
              (t.variant === "info" || !t.variant) &&
                "bg-[var(--color-overlay)] border-[var(--color-line-2)]",
            )}
          >
            {/* 컬러 인디케이터 바 */}
            <span
              aria-hidden
              className="w-1 self-stretch rounded-full shrink-0 mt-0.5"
              style={{
                background:
                  t.variant === "error"
                    ? "var(--color-danger)"
                    : t.variant === "success"
                      ? "var(--color-ok)"
                      : "var(--color-text-3)",
              }}
            />
            <div className="flex-1 min-w-0">
              <Toast.Title className="font-semibold text-[var(--text-body-s)]">
                {t.title}
              </Toast.Title>
              {t.description && (
                <Toast.Description className="text-[var(--text-caption)] text-[var(--color-text-3)] mt-0.5 leading-relaxed">
                  {t.description}
                </Toast.Description>
              )}
            </div>
            {t.action && (
              <Toast.Action altText={t.action.label} asChild>
                <button
                  type="button"
                  onClick={t.action.onClick}
                  className="pressable shrink-0 text-[var(--text-caption)] font-semibold text-[var(--color-cyan)] px-2.5 h-8 rounded-[var(--radius-sm)] hover:bg-[var(--color-elevated)]"
                >
                  {t.action.label}
                </button>
              </Toast.Action>
            )}
          </Toast.Root>
        ))}
        <Toast.Viewport
          className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] m-0 list-none outline-none"
        />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}
