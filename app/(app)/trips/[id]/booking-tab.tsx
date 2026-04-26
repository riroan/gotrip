"use client";

import { useState } from "react";
import { type TripDetail } from "@/lib/hooks/use-trip-data";
import { Button, EmptyState } from "@/components/ui";
import { BookingDialog } from "./booking-dialog";

type Booking = TripDetail["bookings"][number];

type Mode = { kind: "create" } | { kind: "edit"; item: Booking };

type KindMeta = {
  Icon: React.ComponentType<{ className?: string }>;
  color: string;
  label: string;
};

function kindMeta(kind: string): KindMeta {
  if (kind === "flight")
    return { Icon: PlaneIcon, color: "var(--color-cyan)", label: "항공" };
  if (kind === "stay")
    return { Icon: HotelIcon, color: "var(--color-violet)", label: "숙소" };
  return { Icon: TrainIcon, color: "var(--color-amber)", label: "교통" };
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${m}.${day} ${h}:${min}`;
}

export function BookingTab({
  tripId,
  bookings,
}: {
  tripId: number;
  bookings: Booking[];
}) {
  const [mode, setMode] = useState<Mode | null>(null);

  if (bookings.length === 0) {
    return (
      <>
        <EmptyState
          title="아직 예약이 없어"
          description="항공편이나 숙소를 추가하면 여기 모여."
          action={
            <Button onClick={() => setMode({ kind: "create" })}>
              <PlusIcon /> 추가
            </Button>
          }
        />
        <BookingDialog
          tripId={tripId}
          open={mode != null}
          onOpenChange={(v) => !v && setMode(null)}
          mode={mode ?? { kind: "create" }}
        />
      </>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-3 pb-3 border-b border-[var(--color-line)] flex items-center justify-between gap-3">
        <span className="text-[var(--text-micro)] font-mono tracking-wider uppercase text-[var(--color-text-3)]">
          {bookings.length} ITEMS
        </span>
        <button
          type="button"
          onClick={() => setMode({ kind: "create" })}
          className="pressable tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_18%,transparent)] text-[var(--text-micro)] font-mono tracking-wider uppercase"
        >
          <PlusIcon className="w-3 h-3" /> 추가
        </button>
      </div>

      <div className="px-5 pt-4 pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-2.5">
        {bookings.map((b) => (
          <BookingRow
            key={b.id}
            booking={b}
            onClick={() => setMode({ kind: "edit", item: b })}
          />
        ))}
      </div>

      <BookingDialog
        tripId={tripId}
        open={mode != null}
        onOpenChange={(v) => !v && setMode(null)}
        mode={mode ?? { kind: "create" }}
      />
    </div>
  );
}

function BookingRow({
  booking,
  onClick,
}: {
  booking: Booking;
  onClick: () => void;
}) {
  const { Icon, color, label } = kindMeta(booking.kind);
  const startStr = fmtDateTime(booking.startAt);
  const endStr = booking.endAt ? fmtDateTime(booking.endAt) : null;

  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable text-left w-full p-4 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-line-2)] transition-colors flex gap-3"
    >
      <span
        aria-hidden
        className="shrink-0 w-9 h-9 rounded-[var(--radius-md)] inline-flex items-center justify-center"
        style={{ background: `color-mix(in oklab, ${color} 18%, transparent)`, color }}
      >
        <Icon className="w-4.5 h-4.5" />
      </span>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-center gap-1.5 font-mono text-[var(--text-caption)] tracking-wider">
          <span className="text-[var(--color-text)] font-semibold">{startStr}</span>
          {endStr && (
            <>
              <span className="text-[var(--color-text-4)]">→</span>
              <span className="text-[var(--color-text-2)]">{endStr}</span>
            </>
          )}
          <span className="flex-1" />
          <span
            className="text-[var(--text-micro)] uppercase"
            style={{ color }}
          >
            {label}
          </span>
        </div>
        <div className="text-[var(--text-body)] text-[var(--color-text)] font-semibold truncate">
          {booking.title}
        </div>
        {(booking.code || booking.location) && (
          <div className="flex items-center gap-2 min-w-0 text-[var(--text-micro)] text-[var(--color-text-3)]">
            {booking.code && (
              <span className="font-mono whitespace-nowrap">{booking.code}</span>
            )}
            {booking.code && booking.location && (
              <span className="text-[var(--color-text-4)]">·</span>
            )}
            {booking.location && (
              <span className="truncate">{booking.location}</span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className ?? "w-4 h-4"} aria-hidden>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlaneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M2 16l8-3 4-9 2 0 -2 8 6 -2 0 2 -7 3 -1 6 -2 0 -1 -5 -7 2z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HotelIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M3 21V7h11a4 4 0 0 1 4 4v10M3 14h18M7 10h3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrainIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <rect x="5" y="3" width="14" height="14" rx="3" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M5 10h14M9 17l-2 4M15 17l2 4M9 14h.01M15 14h.01"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
