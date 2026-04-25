"use client";

import { cn } from "@/lib/utils";

// 세그먼트 컨트롤 스타일 탭. iOS 느낌의 슬라이딩 배경은 스코프 밖이라
// 단순 활성/비활성 토글로.
type TabsProps<T extends string> = {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: React.ReactNode }>;
  className?: string;
  size?: "sm" | "md";
};

export function Tabs<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "md",
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-surface)] border border-[var(--color-line)] p-0.5",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              // 시각은 32/28px(세그먼트 컨트롤 톤) 유지하되 tap-target 으로 모바일에서 hit area 만 44px 보장.
              "pressable tap-target rounded-[var(--radius-pill)] font-semibold transition-[background-color,color]",
              size === "md" ? "h-8 px-4 text-[var(--text-caption)]" : "h-7 px-3 text-[var(--text-micro)]",
              active
                ? "bg-[var(--color-text)] text-[var(--color-app)]"
                : "bg-transparent text-[var(--color-text-3)] hover:text-[var(--color-text)]",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
