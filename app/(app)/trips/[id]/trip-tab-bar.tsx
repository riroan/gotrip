"use client";

// Trip 디테일 페이지의 탭 바.
// - 모바일 (`< md`): bottom nav (fixed bottom, 아이콘만 — 라벨은 스크린리더용, pb-safe)
// - 데스크탑 (`>= md`): top underline tabs (현재 디자인 그대로)
// 같은 데이터를 두 분기에서 렌더 (CSS-only 분기, SSR-safe).
import { startTransition, useOptimistic } from "react";
import { Clock, List, ListChecks, Ticket, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

import type { TripTabValue } from "@/lib/trip-helpers";
export type { TripTabValue };

export type TripTabOption = {
  value: TripTabValue;
  label: string;
  icon: React.ReactNode;
};

const tabIcon = "w-full h-full";

export const TRIP_TAB_OPTIONS: ReadonlyArray<TripTabOption> = [
  { value: "plan", label: "Plan", icon: <List className={tabIcon} strokeWidth={1.75} /> },
  { value: "today", label: "Today", icon: <Clock className={tabIcon} strokeWidth={1.75} /> },
  { value: "booking", label: "Booking", icon: <Ticket className={tabIcon} strokeWidth={1.75} /> },
  { value: "checklist", label: "Checklist", icon: <ListChecks className={tabIcon} strokeWidth={1.75} /> },
  { value: "expense", label: "Expense", icon: <Wallet className={tabIcon} strokeWidth={1.75} /> },
];

type Props = {
  value: TripTabValue;
  onChange: (v: TripTabValue) => void;
  options?: ReadonlyArray<TripTabOption>;
};

export function TripTabBar({ value: shown, onChange, options = TRIP_TAB_OPTIONS }: Props) {
  // 누르자마자 아이콘부터 바뀌고, 화면은 준비되는 대로 (그동안 다른 탭을 눌러도 막히지 않음)
  const [value, setValue] = useOptimistic(shown);
  const go = (v: TripTabValue) =>
    startTransition(() => {
      setValue(v);
      onChange(v);
    });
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
              onClick={() => go(o.value)}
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
              onClick={() => go(o.value)}
              className={cn(
                "pressable flex-1 min-w-0 flex items-center justify-center h-14 transition-colors",
                active
                  ? "text-[var(--color-cyan)]"
                  : "text-[var(--color-text-3)]",
              )}
            >
              <span aria-hidden className="w-6 h-6">
                {o.icon}
              </span>
              <span className="sr-only">{o.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
