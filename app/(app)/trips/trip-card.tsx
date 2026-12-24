"use client";

import { Check, ShoppingBasket, Wallet } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { SwipeRow, useConfirm } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { formatDayMarker, type TripStatus, timezoneCity } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { deleteTripAction } from "./actions";

type TripCardProps = {
  trip: {
    id: number;
    title: string;
    startDate: Date;
    endDate: Date;
    coverColor: string | null;
    timezone: string;
    _count: { places: number; checklists?: number };
  };
  status?: TripStatus;
  // 여행 중일 때 오늘 일정 요약 (홈에서 앱을 열자마자 다음 행선지 확인)
  today?: {
    total: number;
    left: number;
    next: { label: string; startTime: string | null; now?: boolean } | null;
    /** 오늘 남은 첫 예약. soon: 코앞이라 '다음' 보다 위에 */
    booking: { time: string; label: string; title: string; soon: boolean } | null;
  } | null;
  // 다가오는 여행: 다음에 할 준비 (date 없으면 지금 할 차례)
  prep?: { text: string; date: string | null } | null;
};

function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function TripCard({ trip, status, today, prep }: TripCardProps) {
  const ongoing = status?.kind === "ongoing";
  const past = status?.kind === "past";
  const nights = daysBetween(trip.startDate, trip.endDate);
  const days = nights + 1;
  const bar = trip.coverColor ?? "var(--color-cyan)";

  const confirm = useConfirm();
  const { show } = useToast();
  const [pending, startTransition] = useTransition();

  async function onDelete() {
    const ok = await confirm({
      title: "이 여행을 삭제할까?",
      description: "일정·장소·예약·준비물·경비가 모두 사라져. 되돌릴 수 없어.",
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

  const bookingLine = today?.booking && (
    <div className="flex items-baseline gap-1.5 min-w-0">
      <span className={cn("shrink-0 font-bold", today.booking.soon ? "text-[var(--color-amber)]" : "text-[var(--color-text-2)]")}>{today.booking.label}</span>
      <span className="shrink-0 font-mono tabular-nums">{today.booking.time}</span>
      <span className="truncate text-[var(--color-text)] font-medium">{today.booking.title}</span>
    </div>
  );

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
          // 홈에 있는 동안 여행 데이터·화면 코드까지 미리 — 누른 뒤에 차례로 받느라 느린 통신에서 2초 넘게 뼈대만 보였음.
          // 미리 받은 게 몇 분 지났어도 열리면 useTripData 가 새로 확인함 (기기에 더 새 사본이 있으면 그걸 씀)
          prefetch
          className={cn(
            "liftable group flex gap-4 p-4 rounded-[var(--radius-lg)]",
            "bg-[var(--color-surface)] border hover:bg-[var(--color-elevated)] focus-visible:border-[var(--color-cyan)]",
            // 여행 중: cyan 테두리 + 글로우로 목록에서 바로 눈에 띄게.
            ongoing
              ? "border-[var(--color-cyan)] shadow-[var(--shadow-glow-cyan)] py-5"
              : "border-[var(--color-line)] hover:border-[var(--color-line-2)]",
            // 지난 여행은 흐리게 — 카드 자체에 opacity 를 주면 뒤의 SwipeRow 빨간 삭제 패널이
            // 비쳐 보이므로 배경은 불투명하게 두고 내용만 흐림.
            past && "[&>*]:opacity-60",
          )}
        >
          <div
            aria-hidden
            className="w-1 self-stretch rounded-full transition-[width] group-hover:w-1.5"
            style={{ background: bar }}
          />
          <div className="flex-1 min-w-0">
            {status && status.kind !== "past" && (
              <div className="flex items-baseline gap-2">
                <StatusBadge status={status} />
                {/* 다가오는 여행: 남은 준비물 */}
                {status.kind === "upcoming" && (trip._count.checklists ?? 0) > 0 && (
                  <span className="mb-1.5 text-micro text-[var(--color-amber)]">
                    준비물 {trip._count.checklists}개 남음
                  </span>
                )}
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-title font-bold line-clamp-2 leading-snug tracking-tight">
                {trip.title}
              </h3>
              <span className="text-micro font-mono tracking-wider text-[var(--color-text-3)] uppercase shrink-0">
                {nights}박 {days}일
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 max-[359px]:gap-x-1.5 text-caption text-[var(--color-text-3)] whitespace-nowrap">
              <span className="font-mono">
                {formatDayMarker(trip.startDate)} – {formatDayMarker(trip.endDate)}
              </span>
              <span className="opacity-40">·</span>
              <span>{timezoneCity(trip.timezone)}</span>
              <span className="opacity-40">·</span>
              <span className="font-mono tabular-nums">
                장소 {trip._count.places}
              </span>
            </div>
            {prep && (
              <div className="mt-2.5 pt-2.5 border-t border-[var(--color-line)] flex items-baseline gap-1.5 text-caption">
                <span className="shrink-0 font-bold tabular-nums text-[var(--color-cyan)]">{prep.date ? formatDayMarker(`${prep.date}T00:00:00Z`) : "지금"}</span>
                <span className="min-w-0 line-clamp-2 text-[var(--color-text-2)]">{prep.text}</span>
              </div>
            )}
            {today && (today.total > 0 || today.booking) && (
              <div className="mt-2.5 pt-2.5 border-t border-[var(--color-line)] text-caption">
                {today.booking?.soon && bookingLine}
                {today.total === 0 ? null : today.next ? (
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="shrink-0 font-bold text-[var(--color-cyan)]">{today.next.now ? "지금" : "다음"}</span>
                    {today.next.startTime && (
                      <span className="shrink-0 font-mono tabular-nums">{today.next.startTime}</span>
                    )}
                    <span className="truncate text-[var(--color-text)] font-medium">{today.next.label}</span>
                  </div>
                ) : today.left > 0 ? (
                  // 시간은 다 지났는데 '다녀왔어' 체크를 안 한 곳이 있음 — 다 다녀왔다고 하면 거짓말
                  <div className="font-semibold text-[var(--color-text-2)]">오늘 일정 시간은 다 지났어</div>
                ) : (
                  <div className="font-semibold text-[var(--color-ok)]">오늘 일정 다 다녀왔어 <Check aria-hidden className="inline w-4 h-4 align-[-0.15em]" /></div>
                )}
                {today.booking && !today.booking.soon && bookingLine}
                {today.total > 0 && (
                  <div className="mt-0.5 text-[var(--color-text-3)] font-mono tabular-nums">
                    오늘 {today.total}곳 · 남은 {today.left}곳
                  </div>
                )}
              </div>
            )}
          </div>
        </Link>
      </SwipeRow>
      {/* 여행 중: 앱을 열자마자 자주 하는 두 가지 (카드 자체는 Today) — 카드 전체가 링크라 그 안에 못 넣어 아래 줄로.
          체크리스트 탭은 여행 중이면 '살 것' 목록부터 열림 */}
      {ongoing && (
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <Link
            href={`/trips/${trip.id}?record=1`}
            prefetch
            className="pressable h-11 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] text-caption font-semibold text-[var(--color-text)]"
          >
            <Wallet aria-hidden className="w-4 h-4 text-[var(--color-cyan)]" />
            경비 기록
          </Link>
          <Link
            href={`/trips/${trip.id}?tab=checklist`}
            prefetch
            className="pressable h-11 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] text-caption font-semibold text-[var(--color-text)]"
          >
            <ShoppingBasket aria-hidden className="w-4 h-4 text-[var(--color-cyan)]" />
            살 것
          </Link>
        </div>
      )}
    </li>
  );
}

// 여행 중: "여행 중 · DAY 3/5", 다가오는: "D-12" (내일이면 "내일 출발").
function StatusBadge({ status }: { status: TripStatus }) {
  if (status.kind === "ongoing") {
    return (
      <span className="inline-flex items-center gap-1.5 mb-2 px-2 py-0.5 rounded-[var(--radius-pill)] bg-[var(--color-cyan)] text-[var(--color-app)] text-micro font-mono font-bold tracking-wider">
        <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-[var(--color-app)] animate-pulse" />
        여행 중 · DAY {status.dayNumber}/{status.totalDays}
        {/* 1주 이상: 얼마나 지났는지 막대 — 한 달 살기에서 "벌써 절반" 감 */}
        {status.totalDays >= 7 && (
          <span
            aria-hidden
            className="ml-0.5 w-10 h-1 rounded-full bg-[color-mix(in_oklab,var(--color-app)_35%,transparent)] overflow-hidden"
          >
            <span
              className="block h-full bg-[var(--color-app)]"
              style={{ width: `${Math.round((status.dayNumber / status.totalDays) * 100)}%` }}
            />
          </span>
        )}
      </span>
    );
  }
  if (status.kind === "upcoming") {
    return (
      <span className="inline-flex mb-1.5 text-micro font-mono font-bold tracking-wider text-[var(--color-cyan)]">
        {status.daysUntil === 1 ? "내일 출발" : `D-${status.daysUntil}`}
      </span>
    );
  }
  return null;
}
