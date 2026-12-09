"use client";

// Trip 디테일 페이지의 탭 바.
// - 모바일 (`< md`): bottom nav (fixed bottom, 아이콘 + 라벨, pb-safe)
// - 데스크탑 (`>= md`): top underline tabs (현재 디자인 그대로)
// 같은 데이터를 두 분기에서 렌더 (CSS-only 분기, SSR-safe).
import { cn } from "@/lib/utils";

import type { TripTabValue } from "@/lib/trip-helpers";
export type { TripTabValue };

export type TripTabOption = {
  value: TripTabValue;
  label: string;
  icon: React.ReactNode;
};

export const TRIP_TAB_OPTIONS: ReadonlyArray<TripTabOption> = [
  { value: "plan", label: "Plan", icon: <PlanIcon /> },
  { value: "today", label: "Today", icon: <TodayIcon /> },
  { value: "booking", label: "Booking", icon: <BookingIcon /> },
  { value: "checklist", label: "Checklist", icon: <ChecklistIcon /> },
  { value: "expense", label: "Expense", icon: <ExpenseIcon /> },
];

type Props = {
  value: TripTabValue;
  onChange: (v: TripTabValue) => void;
  options?: ReadonlyArray<TripTabOption>;
};

export function TripTabBar({ value, onChange, options = TRIP_TAB_OPTIONS }: Props) {
  return (
    <>
      {/* 데스크탑: top underline tabs — 글로벌 헤더 바로 아래에 고정 (예전 top-0 은 헤더 뒤로 숨었음).
          높이 44px 고정 = globals.css --tabbar-h */}
      <div
        role="tablist"
        className="hidden md:sticky md:top-[var(--header-h)] md:h-[44px] md:z-10 md:flex md:items-stretch md:border-b md:border-[var(--color-line)] md:bg-[var(--color-app)]/95 md:backdrop-blur"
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
                "pressable tap-target flex-1 min-w-0 h-11 text-caption font-semibold transition-colors relative",
                active
                  ? "text-[var(--color-text)]"
                  : "text-[var(--color-text-3)] hover:text-[var(--color-text-2)]",
              )}
            >
              {o.label}
              <span
                aria-hidden
                className={cn(
                  "absolute left-3 right-3 -bottom-px h-[2px] rounded-full transition-opacity",
                  active ? "bg-[var(--color-cyan)] opacity-100" : "opacity-0",
                )}
              />
            </button>
          );
        })}
      </div>

      {/* 모바일: bottom nav (fixed) */}
      <nav
        role="tablist"
        aria-label="Trip 탭"
        className="md:hidden fixed left-0 right-0 bottom-0 z-30 flex items-stretch border-t border-[var(--color-line)] bg-[var(--color-app)]/95 backdrop-blur pb-safe pl-safe pr-safe"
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
                "pressable flex-1 min-w-0 flex flex-col items-center justify-center gap-1 pt-3 pb-3 transition-colors",
                active
                  ? "text-[var(--color-cyan)]"
                  : "text-[var(--color-text-3)]",
              )}
            >
              <span aria-hidden className="w-6 h-6">
                {o.icon}
              </span>
              <span
                className={cn(
                  "text-[12px] leading-none font-semibold tracking-tight",
                  active
                    ? "text-[var(--color-text)]"
                    : "text-[var(--color-text-4)]",
                )}
              >
                {o.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

// 아이콘 — lucide.dev 디자인 참고, inline SVG. 24x24 viewBox, stroke-currentColor.
function PlanIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full" aria-hidden>
      <path
        d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TodayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M12 7v5l3 2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BookingIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full" aria-hidden>
      <path
        d="M2 12c0-1 1-2 2-2s2 1 2 2-1 2-2 2-2-1-2-2zm5 0h15M22 12c0-1-1-2-2-2s-2 1-2 2 1 2 2 2 2-1 2-2zM4 7h16v10H4z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ExpenseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full" aria-hidden>
      <rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.75" />
      <path d="M3 10h18M16 15h2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

function ChecklistIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full" aria-hidden>
      <path
        d="M3 6l2 2 4-4M3 12l2 2 4-4M3 18l2 2 4-4M13 7h8M13 13h8M13 19h8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
