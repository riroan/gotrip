"use client";

import { useState } from "react";
import { type TripDetail } from "@/lib/hooks/use-trip-data";
import { Button, EmptyState } from "@/components/ui";
import { BookingDialog } from "./booking-dialog";
import { HotelIcon, PlaneIcon, TrainIcon } from "./booking-icons";
import { formatBookingTime, isBookingPast } from "@/lib/booking-time";
import { CopyCode, LocationLink } from "./copy-code";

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


export function BookingTab({
  tripId,
  bookings,
  timezone,
}: {
  tripId: number;
  bookings: Booking[];
  timezone: string;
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
          {bookings.length} {bookings.length === 1 ? "ITEM" : "ITEMS"}
        </span>
        <button
          type="button"
          onClick={() => setMode({ kind: "create" })}
          className="pressable tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_18%,transparent)] text-[var(--text-micro)] font-mono tracking-wider uppercase"
        >
          <PlusIcon className="w-3 h-3" /> 추가
        </button>
      </div>

      <div className="px-5 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-2.5">
        {bookings.map((b) => (
          <BookingRow
            key={b.id}
            booking={b}
            past={isBookingPast(b, timezone)}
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
  past,
  onClick,
}: {
  booking: Booking;
  // 이미 끝난 예약 — 흐리게 (다가오는 예약이 눈에 띄게)
  past: boolean;
  onClick: () => void;
}) {
  const { Icon, color, label } = kindMeta(booking.kind);
  // 티켓에 적힌 현지 시각 그대로 (lib/booking-time.ts).
  const startStr = formatBookingTime(booking.startAt, booking.localTime);
  const endStr = booking.endAt ? formatBookingTime(booking.endAt, booking.localTime) : null;

  return (
    // 카드 안에 복사 버튼(button)을 두기 위해 카드 자체는 div role=button (button 중첩 불가).
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      aria-label={`${booking.title} 편집`}
      data-past={past || undefined}
      className="data-[past]:[&>*]:opacity-50 pressable cursor-pointer text-left w-full p-4 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-line-2)] transition-colors flex gap-3"
    >
      <span
        aria-hidden
        className="shrink-0 w-9 h-9 rounded-[var(--radius-md)] inline-flex items-center justify-center"
        style={{ background: `color-mix(in oklab, ${color} 18%, transparent)`, color }}
      >
        <Icon className="w-4.5 h-4.5" />
      </span>
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        {/* 1줄: title (flex-1 truncate) + 종류 라벨 (우측 끝). 모바일에서 시간 row 와
            한 줄에 같이 두면 좁은 폭에 라벨이 한 글자씩 wrap 되던 문제 분리 해결. */}
        <div className="flex items-baseline gap-2">
          <span className="flex-1 min-w-0 truncate text-[var(--text-body)] text-[var(--color-text)] font-semibold">
            {booking.title}
          </span>
          <span
            className="shrink-0 text-[var(--text-micro)] uppercase tracking-wider whitespace-nowrap"
            style={{ color }}
          >
            {label}
          </span>
        </div>
        {/* 2줄: 시간. 단일 시작이면 한 chunk, 시작→종료면 wrap 허용해 좁은 폭에서도 깔끔. */}
        <div className="font-mono text-[var(--text-caption)] tracking-wider flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="text-[var(--color-text)] font-semibold whitespace-nowrap">
            {startStr}
          </span>
          {endStr && (
            <>
              <span className="text-[var(--color-text-4)]">→</span>
              <span className="text-[var(--color-text-2)] whitespace-nowrap">
                {endStr}
              </span>
            </>
          )}
        </div>
        {(booking.code || booking.location) && (
          <div className="flex items-center gap-2 min-w-0 text-[var(--text-micro)] text-[var(--color-text-3)]">
            {booking.code && (
              <CopyCode code={booking.code} />
            )}
            {booking.code && booking.location && (
              <span className="text-[var(--color-text-4)]">·</span>
            )}
            {booking.location && (
              <LocationLink location={booking.location} kind={booking.kind} />
            )}
          </div>
        )}
      </div>
    </div>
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

