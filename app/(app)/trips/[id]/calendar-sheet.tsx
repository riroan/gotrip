"use client";

// 캘린더에 넣기 — 따라오는 구독이 기본, 지금 예약만 한 번 넣는 .ics 는 아래 작게.
import { CalendarLink } from "@/components/calendar-link";
import { DraggableSheet } from "@/components/ui";

export function CalendarSheet({ tripId, open, onOpenChange }: { tripId: number; open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <DraggableSheet open={open} onOpenChange={onOpenChange} title="캘린더에 넣기">
      <div className="mt-3">
        <CalendarLink />
      </div>
      <div className="mt-5 pt-4 border-t border-[var(--color-line)]">
        {/* iPhone: 열면 캘린더 "모든 이벤트 추가" — 비행기 2시간 전 알림 포함 */}
        <a
          href={`/api/trips/${tripId}/calendar`}
          className="pressable tap-target text-body-s text-[var(--color-cyan)] underline underline-offset-4"
        >
          지금 예약만 한 번 넣기
        </a>
        <p className="mt-1.5 text-micro text-[var(--color-text-3)]">
          예약번호와 출발 전 알림까지 들어가. 나중에 바꾼 건 안 따라가.
        </p>
      </div>
    </DraggableSheet>
  );
}
