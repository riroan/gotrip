"use client";

// 최소한의 토스트 시스템. Radix Toast 사용.
// 전역 context 로 showToast(message, variant?) 를 어디서든 호출 가능.
import * as Toast from "@radix-ui/react-toast";
import { createContext, useContext, useState, useCallback, useId } from "react";
import { cn } from "./utils";

type Variant = "info" | "success" | "error";

type ToastMessage = {
  id: string;
  title: string;
  description?: string;
  variant: Variant;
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

  const show = useCallback<ToastContextValue["show"]>((msg) => {
    const id = `${counter}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((cur) => [...cur, { ...msg, id }]);
  }, [counter]);

  const remove = useCallback((id: string) => {
    setItems((cur) => cur.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      <Toast.Provider swipeDirection="right" duration={3500}>
        {children}
        {items.map((t) => (
          <Toast.Root
            key={t.id}
            onOpenChange={(open) => {
              if (!open) remove(t.id);
            }}
            className={cn(
              "rounded-lg border px-4 py-3 shadow-xl",
              "data-[state=open]:animate-in data-[state=open]:slide-in-from-right",
              "data-[state=closed]:animate-out data-[state=closed]:fade-out",
              t.variant === "error" &&
                "bg-[color:var(--color-cat-food)]/10 border-[color:var(--color-cat-food)]/40",
              t.variant === "success" &&
                "bg-[color:var(--color-cat-sight)]/10 border-[color:var(--color-cat-sight)]/40",
              (t.variant === "info" || !t.variant) &&
                "bg-[color:var(--color-surface)] border-[color:var(--color-border)]",
            )}
          >
            <Toast.Title className="font-semibold text-sm">{t.title}</Toast.Title>
            {t.description && (
              <Toast.Description className="text-xs text-[color:var(--color-fg-muted)] mt-1">
                {t.description}
              </Toast.Description>
            )}
          </Toast.Root>
        ))}
        <Toast.Viewport className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[320px] max-w-[calc(100vw-2rem)] m-0 list-none outline-none" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}
