import * as React from "react";
import { cn } from "@/lib/utils";

type Size = "sm" | "md" | "lg";

type IconButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  size?: Size;
  label: string; // 접근성 — 아이콘만 있을 때 aria-label 강제
};

const sizes: Record<Size, string> = {
  // sm/md 는 시각 사이즈 32/40px — 모바일 44px 권장에 미달하므로 tap-target 으로 hit area 만 확장.
  sm: "tap-target w-8 h-8 text-[var(--text-caption)]",
  md: "tap-target w-10 h-10 text-[var(--text-body)]",
  lg: "w-12 h-12 text-[var(--text-title)]",
};

const iconBase =
  "pressable inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]";

// 링크를 아이콘 버튼 모양으로 (<a> 안에 <button> 중첩 금지). aria-label 은 링크에 직접.
export function iconButtonClass(size: Size = "md", className?: string) {
  return cn(iconBase, sizes[size], className);
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton({ className, size = "md", label, children, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        className={cn(
          "pressable inline-flex items-center justify-center rounded-[var(--radius-md)]",
          "text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          sizes[size],
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);
