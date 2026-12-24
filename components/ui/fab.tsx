import Link from "next/link";
import type { Route } from "next";
import { cn } from "@/lib/utils";

// Floating Action Button. 고정 위치 + 엘리베이션 + press 애니메이션.
export function Fab({
  href,
  label,
  children,
  className,
}: {
  href: Route | string;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href as Route}
      prefetch
      aria-label={label}
      // 홈 인디케이터·노치 회피: right/bottom 에 env(safe-area-inset-*) 가산.
      style={{
        right: "calc(env(safe-area-inset-right) + 1.25rem)",
        bottom: "calc(env(safe-area-inset-bottom) + 1.25rem)",
      }}
      className={cn(
        "pressable fixed z-40",
        "flex items-center justify-center w-14 h-14 rounded-[var(--radius-pill)]",
        "bg-[var(--color-cyan)] text-[var(--color-app)]",
        "shadow-[var(--shadow-float)] hover:brightness-110",
        "focus-visible:shadow-[var(--shadow-float),0_0_0_4px_color-mix(in_oklab,var(--color-cyan)_30%,transparent)]",
        className,
      )}
    >
      {children}
    </Link>
  );
}
