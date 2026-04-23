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
      aria-label={label}
      className={cn(
        "pressable fixed right-5 bottom-5 z-40",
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
