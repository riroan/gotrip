"use client";

// 숙소 후보 비교 — 정하기 전 단계. 관리비·광열비·청소비까지 더한 총액으로 줄 세우고, 고르면 숙소 예약으로.
import { StayCompareSheet } from "./sheets";
import { useState } from "react";
import { ChevronRight, Scale } from "lucide-react";
import { type TripDetail } from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";

// 한 달 살기 숙소에서 갈리는 것들
/** 숙소를 아직 다 안 정한 여행에서만 — 후보가 있거나 일주일 넘는 여행 */
export function StayCompareCard({ trip, className }: { trip: TripDetail; className?: string }) {
  const [open, setOpen] = useState(false);
  const options = trip.stayOptions ?? [];
  const nights = trip.days.length - 1;
  const hasStay = trip.bookings.some((b) => b.kind === "stay");
  if (nights < 1 || (options.length === 0 && (hasStay || nights < 6))) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("pressable w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] text-left", className)}
      >
        <Scale aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-violet)]" />
        <span className="flex-1 min-w-0">
          <span className="block text-body-s font-semibold">숙소 후보 비교{options.length > 0 && ` · ${options.length}곳`}</span>
          <span className="block text-caption text-[var(--color-text-3)]">
            {options.length > 0 ? "관리비·청소비까지 더한 총액 순" : `관리비·청소비까지 더하면 ${nights}박에 얼마인지`}
          </span>
        </span>
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-4)]" />
      </button>
      <StayCompareSheet trip={trip} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
