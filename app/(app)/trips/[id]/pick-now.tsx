"use client";

import { useState } from "react";
import { Dices } from "lucide-react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { PickNowSheet } from "./sheets";

type Props = { trip: TripDetail; todayIdx: number; now: Date; userLocation: { lat: number; lng: number } | null };

/** 저장한 곳이 있을 때만 — Today 일정 아래 */
export function PickNow(props: Props) {
  const [open, setOpen] = useState(false);
  if (!props.trip.places.some((p) => p.category !== "stay")) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pressable mt-4 w-full h-12 inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-line-2)] bg-[var(--color-surface)] text-body-s font-semibold"
      >
        <Dices aria-hidden className="w-4 h-4 text-[var(--color-cyan)]" />
        지금 어디 갈까
      </button>
      <PickNowSheet {...props} open={open} onOpenChange={setOpen} />
    </>
  );
}
