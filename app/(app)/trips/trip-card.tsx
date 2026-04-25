"use client";

import Link from "next/link";
import { useTransition } from "react";
import { SwipeRow, useConfirm } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { deleteTripAction } from "./actions";

type TripCardProps = {
  trip: {
    id: number;
    title: string;
    startDate: Date;
    endDate: Date;
    coverColor: string | null;
    timezone: string;
    _count: { places: number };
  };
};

const weekday = ["일", "월", "화", "수", "목", "금", "토"];

function fmt(d: Date) {
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function TripCard({ trip }: TripCardProps) {
  const nights = daysBetween(trip.startDate, trip.endDate);
  const days = nights + 1;
  const bar = trip.coverColor ?? "var(--color-cyan)";

  const confirm = useConfirm();
  const { show } = useToast();
  const [pending, startTransition] = useTransition();

  async function onDelete() {
    const ok = await confirm({
      title: "이 여행을 삭제할까?",
      description: "Day · DayItem · Place 전부 사라져. 되돌릴 수 없음.",
      confirmLabel: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    startTransition(async () => {
      try {
        await deleteTripAction(trip.id);
      } catch (e) {
        // Next 의 redirect() 는 throw 로 흘러 — 진짜 에러만 토스트
        const msg = (e as Error)?.message ?? "";
        if (!msg.includes("NEXT_REDIRECT")) {
          show({
            variant: "error",
            title: "삭제 실패",
            description: "다시 시도해줘",
          });
        }
      }
    });
  }

  return (
    <li>
      <SwipeRow
        overlap={16}
        actions={
          <button
            type="button"
            onClick={onDelete}
            disabled={pending}
            aria-label={`${trip.title} 삭제`}
            className="pressable w-full h-full flex items-center justify-center
                       bg-[var(--color-danger)] text-[var(--color-app)]
                       disabled:opacity-60 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" aria-hidden>
              <path
                d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        }
      >
        <Link
          href={`/trips/${trip.id}`}
          // 우측 rounded 제거 — 자체 둥근 모서리의 "bite" 가 뒤의 빨간 패널을 노출시키는 문제 회피.
          // 시각적 둥근 우측은 SwipeRow 마스크(overflow-hidden + rounded-lg)가 처리.
          className="liftable group flex gap-4 p-4 rounded-l-[var(--radius-lg)]
                     bg-[var(--color-surface)] border border-[var(--color-line)]
                     hover:border-[var(--color-line-2)] hover:bg-[var(--color-elevated)]
                     focus-visible:border-[var(--color-cyan)]"
        >
          <div
            aria-hidden
            className="w-1 self-stretch rounded-full transition-[width] group-hover:w-1.5"
            style={{ background: bar }}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[var(--text-title)] font-bold truncate tracking-tight">
                {trip.title}
              </h3>
              <span className="text-[var(--text-micro)] font-mono tracking-wider text-[var(--color-text-3)] uppercase shrink-0">
                {nights}박 {days}일
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[var(--text-caption)] text-[var(--color-text-3)]">
              <span className="font-mono">
                {fmt(trip.startDate)} – {fmt(trip.endDate)}
              </span>
              <span className="opacity-40">·</span>
              <span>{trip.timezone.replace("Asia/", "")}</span>
              <span className="opacity-40">·</span>
              <span className="font-mono tabular-nums">
                장소 {trip._count.places}
              </span>
            </div>
          </div>
        </Link>
      </SwipeRow>
    </li>
  );
}
