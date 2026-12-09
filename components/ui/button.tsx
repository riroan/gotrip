import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "tonal" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

type ButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  variant?: Variant;
  size?: Size;
  full?: boolean;
};

const base =
  "pressable relative inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] font-semibold whitespace-nowrap select-none disabled:opacity-50 disabled:cursor-not-allowed";

const sizes: Record<Size, string> = {
  // sm 은 시각 32px 이라 모바일 권장 44px 미달 — tap-target 으로 hit area 만 확장.
  sm: "tap-target h-8 px-3 text-[var(--text-caption)]",
  md: "h-10 px-4 text-[var(--text-body)]",
  lg: "h-12 px-5 text-[var(--text-body)]",
};

const variants: Record<Variant, string> = {
  primary:
    "bg-[var(--color-cyan)] text-[var(--color-app)] hover:brightness-110",
  tonal:
    "bg-[var(--color-elevated)] text-[var(--color-text)] hover:bg-[var(--color-overlay)] border border-[var(--color-line)]",
  ghost:
    "bg-transparent text-[var(--color-text-2)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]",
  danger:
    "bg-transparent text-[var(--color-danger)] hover:bg-[color-mix(in_oklab,var(--color-danger)_14%,transparent)]",
};

// 링크(<Link>)를 버튼 모양으로 — <a> 안에 <button> 을 넣으면 잘못된 HTML 이고 스크린리더·탭 이동이 두 번.
export function buttonClass(
  opts: { variant?: Variant; size?: Size; full?: boolean } = {},
  className?: string,
) {
  const { variant = "primary", size = "md", full } = opts;
  return cn(base, sizes[size], variants[variant], full && "w-full", className);
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant = "primary", size = "md", full, children, ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        className={cn(base, sizes[size], variants[variant], full && "w-full", className)}
        {...props}
      >
        {children}
      </button>
    );
  },
);
