import * as React from "react";
import { cn } from "@/lib/utils";

type Size = "sm" | "md" | "lg";

type IconButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  size?: Size;
  label: string; // 접근성 — 아이콘만 있을 때 aria-label 강제
};

const sizes: Record<Size, string> = {
  sm: "w-8 h-8 text-[var(--text-caption)]",
  md: "w-10 h-10 text-[var(--text-body)]",
  lg: "w-12 h-12 text-[var(--text-title)]",
};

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
