import { cn } from "@/lib/utils";

// 알약 모양 선택 칩 (통화·분류·기간·시간대 등). active 면 청록 강조.
export function chipClass(active: boolean, className?: string) {
  return cn(
    "pressable tap-target px-2.5 h-8 rounded-[var(--radius-pill)] text-caption border whitespace-nowrap",
    active
      ? "border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_14%,transparent)]"
      : "border-[var(--color-line-2)] text-[var(--color-text-3)]",
    className,
  );
}
