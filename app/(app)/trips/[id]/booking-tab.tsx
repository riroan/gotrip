"use client";

import { dateFormat } from "@/lib/intl";
import { CalendarPlus, CarTaxiFront, TicketsPlane } from "lucide-react";
import { useEffect, useState } from "react";
import { revealWhenReady } from "@/lib/reveal";
import { type TripDetail, useDeleteBookingWithUndo } from "@/lib/hooks/use-trip-data";
import { Button, EmptyState, SwipeRow } from "@/components/ui";
import { BookingDialog, CalendarSheet } from "./sheets";
import { HotelIcon, PlaneIcon, ReserveIcon, TrainIcon } from "./booking-icons";
import {
  formatBookingEnd, formatBookingTime,
  bookingIsoToInput,
  isBookingPast,
  minutesUntilStart,
  formatCountdown,
  freeCancelDaysLeft,
  bookingEventsOn,
} from "@/lib/booking-time";
import { Fragment } from "react";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { stayGaps } from "@/lib/stay-gaps";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { airportBy, isDomesticRoute } from "@/lib/airports";
import { formatDayMarker } from "@/lib/trip-helpers";
import { bigBagTip } from "@/lib/shinkansen";
import { cn } from "@/lib/utils";
import { CopyCode, LocationLink } from "./copy-code";
import { ShowAddressButton } from "./show-address";
import { StayCompareCard } from "./stay-compare";
import { StayToMap } from "./stay-to-map";

type Booking = TripDetail["bookings"][number];

// gap: 숙소 없는 밤 구간에서 열면 숙소·체크인/아웃을 미리 채움
type Mode = { kind: "create"; gap?: { from: string; to: string }; preset?: { kind: "flight"; title: string; date: string; time: string } } | { kind: "edit"; item: Booking };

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
  if (kind === "activity")
    return { Icon: ReserveIcon, color: "var(--color-danger)", label: "식당·체험" };
  return { Icon: TrainIcon, color: "var(--color-amber)", label: "교통" };
}


export function BookingTab({
  trip,
  tripId,
  bookings,
  timezone,
  tripStart,
  tripEnd,
  places,
  days,
  focus,
}: {
  /** 숙소 후보 비교용 */
  trip: TripDetail;
  tripId: number;
  bookings: Booking[];
  timezone: string;
  /** 숙소 예약을 지도(Plan 의 숙소 장소)에 올리는 버튼용 */
  places: TripDetail["places"];
  days: TripDetail["days"];
  /** 찾기에서 고른 예약 — 접어 둔 지난 예약이면 펼치고 그 카드로 */
  focus?: { id: number; key: number } | null;
  /** 여행 첫날·마지막 날 (YYYY-MM-DD…) — 숙소 없는 밤 계산 */
  tripStart?: string;
  tripEnd?: string;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const deleteWithUndo = useDeleteBookingWithUndo(tripId);
  // 날짜 헤더가 섞이지 않도록 티켓 현지 시각 기준으로 정렬 (서버도 정렬해 주지만 예전 방식 데이터와
  // 섞일 수 있어 한 번 더)
  const sortedAll = [...bookings].sort((a, b) =>
    bookingIsoToInput(a.startAt, a.localTime).localeCompare(bookingIsoToInput(b.startAt, b.localTime)),
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [seenFocus, setSeenFocus] = useState<number | null>(null);
  if (focus && focus.key !== seenFocus) {
    setSeenFocus(focus.key);
    const b = bookings.find((x) => x.id === focus.id);
    if (b && isBookingPast(b, timezone)) setShowPast(true);
  }
  const focusKey = focus?.key;
  useEffect(() => {
    if (focus) return revealWhenReady(`[data-find="booking-${focus.id}"]`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);
  // 숙소 예약이 없는 밤 (숙소를 하나라도 넣었을 때만) — 기간을 늘리거나 도시를 옮기는 여행에서 빈 밤을 놓치지 않게
  // 화면이 붙은 뒤에만 — 예전 방식(기기 시간대) 예약은 서버(UTC)와 날짜가 달라질 수 있음
  const hydrated = useHydrated();
  const gaps = hydrated && tripStart && tripEnd ? stayGaps(tripStart, tripEnd, bookings) : [];
  // 숙소를 다 정했으면 후보 비교는 목록 아래로 — 취소하고 다시 고를 때나 봄
  const stayDone = bookings.some((b) => b.kind === "stay") && gaps.length === 0;
  const noReturn =
    hydrated &&
    !!tripEnd &&
    bookings.some((b) => b.kind === "flight") &&
    !bookingEventsOn(bookings, tripEnd.slice(0, 10)).some((e) => e.booking.kind === "flight");
  // 여행지 기준 오늘 날짜 — 숙박 중 표시용 (서버 렌더에선 null)
  const nowMin = useNowMinute();
  let todayISO: string | null = null;
  try {
    todayISO = nowMin ? dateFormat("en-CA", { timeZone: timezone }).format(nowMin) : null;
  } catch {
    /* 잘못된 시간대 */
  }
  // 어제까지 끝난 예약은 접어 둠 — 여행 중에 탄 입국편이 늘 맨 위에 있던 것. 오늘 끝난 건 아직 볼 일이 있어 그대로,
  // 남은 예약이 없으면(끝난 여행) 다 보여 줌
  const isOld = (b: (typeof bookings)[number]) =>
    !(b.kind === "stay" && !b.endAt) && // 체크아웃을 안 적은 숙소는 아직 묵는 중일 수 있음
    isBookingPast(b, timezone) && (todayISO == null || bookingIsoToInput(b.endAt ?? b.startAt, b.localTime).slice(0, 10) < todayISO);
  const oldCount = sortedAll.filter(isOld).length;
  const pastCount = oldCount < sortedAll.length ? oldCount : 0;
  const sorted = pastCount > 0 && !showPast ? sortedAll.filter((b) => !isOld(b)) : sortedAll;

  if (bookings.length === 0) {
    return (
      <>
        <div className="px-5 pt-4 empty:hidden md:max-w-3xl md:mx-auto md:w-full">
          <StayCompareCard trip={trip} />
        </div>
        <EmptyState
          aboveTabBar
          icon={<TicketsPlane aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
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
      <div className="px-5 pt-3 pb-3 border-b border-[var(--color-line)] flex items-center justify-between gap-3 md:max-w-3xl md:mx-auto md:w-full">
        <span className="text-micro font-mono tracking-wider uppercase text-[var(--color-text-3)]">
          예약 {bookings.length}개
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCalendarOpen(true)}
            className="pressable tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--color-line-2)] text-[var(--color-text-2)] text-micro"
          >
            <CalendarPlus aria-hidden className="w-4 h-4" /> 캘린더에 넣기
          </button>
          <button
            type="button"
            onClick={() => setMode({ kind: "create" })}
            className="pressable tap-target inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_18%,transparent)] text-micro font-mono tracking-wider uppercase"
          >
            <PlusIcon className="w-3 h-3" /> 추가
          </button>
        </div>
      </div>

      <div className="px-5 pt-4 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-28 flex flex-col gap-2.5 md:max-w-3xl md:mx-auto md:w-full">
        <NextBookingCountdown bookings={bookings} timezone={timezone} />
        {gaps.length > 0 && (
          <button
            type="button"
            onClick={() => setMode({ kind: "create", gap: { from: gaps[0].from, to: gaps[0].to } })}
            className="pressable text-left rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-amber)_45%,var(--color-line))] bg-[var(--color-surface)] px-3 py-2.5"
          >
            <span className="block text-body-s font-semibold">숙소 예약이 없는 밤</span>
            <span className="block text-caption text-[var(--color-text-2)] tabular-nums">
              {gaps
                .map((g) => {
                  const md = (iso: string) => `${Number(iso.slice(5, 7))}.${Number(iso.slice(8, 10))}`;
                  return g.nights === 1 ? `${md(g.from)} (1박)` : `${md(g.from)}–${md(g.to)} (${g.nights}박)`;
                })
                .join(" · ")}
            </span>
            <span className="block text-micro text-[var(--color-cyan)]">숙소 추가하기</span>
          </button>
        )}
        {!stayDone && <StayCompareCard trip={trip} />}
        {/* 가는 편만 넣었을 때 — 귀국편이 있어야 마지막 날 공항 갈 시각이 나옴 */}
        {noReturn && tripEnd && todayISO && todayISO <= tripEnd.slice(0, 10) && (
          <button
            type="button"
            onClick={() => setMode({ kind: "create", preset: { kind: "flight", title: "귀국편", date: tripEnd.slice(0, 10), time: "10:00" } })}
            className="pressable tap-target self-start text-left text-caption text-[var(--color-text-2)]"
          >
            귀국편 예약이 없어 — <span className="text-[var(--color-cyan)]">추가하기</span>
          </button>
        )}
        {pastCount > 0 && (
          <button
            type="button"
            onClick={() => setShowPast((v) => !v)}
            aria-expanded={showPast}
            className="pressable self-start h-9 px-3 rounded-full border border-dashed border-[var(--color-line-2)] text-caption text-[var(--color-text-2)]"
          >
            {showPast ? "지난 예약 숨기기" : `지난 예약 ${pastCount}개 보기`}
          </button>
        )}
        {sorted.map((b, i) => {
          // 날짜가 바뀌는 곳마다 "12.7 월" 헤더 (시작 시각 기준, 티켓 현지 날짜)
          const date = bookingIsoToInput(b.startAt, b.localTime).slice(0, 10);
          const prevDate =
            i > 0 ? bookingIsoToInput(sorted[i - 1].startAt, sorted[i - 1].localTime).slice(0, 10) : null;
          return (
            <Fragment key={b.id}>
              {date !== prevDate && (
                <h3 className={cn("text-caption font-semibold text-[var(--color-text-3)] font-mono", (i > 0 || pastCount > 0) && "mt-3")}>
                  {formatDayMarker(`${date}T00:00:00Z`)}
                </h3>
              )}
              <SwipeRow
                className="rounded-[var(--radius-lg)]"
                overlap={16}
                actions={
                  <button
                    type="button"
                    onClick={() => deleteWithUndo(b.id, b.title)}
                    aria-label={`${b.title} 삭제`}
                    className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)]"
                  >
                    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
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
                <BookingRow
                  booking={b}
                  past={isBookingPast(b, timezone)}
                  todayISO={todayISO}
                  onClick={() => setMode({ kind: "edit", item: b })}
                  toMap={b.kind === "stay" && <StayToMap tripId={tripId} booking={b} places={places} days={days} />}
                />
              </SwipeRow>
            </Fragment>
          );
        })}
        {stayDone && <StayCompareCard trip={trip} />}
      </div>

      <CalendarSheet tripId={tripId} open={calendarOpen} onOpenChange={setCalendarOpen} />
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
  todayISO,
  onClick,
  toMap,
}: {
  booking: Booking;
  todayISO?: string | null;
  // 이미 끝난 예약 — 흐리게 (다가오는 예약이 눈에 띄게)
  past: boolean;
  onClick: () => void;
  toMap?: React.ReactNode;
}) {
  const { Icon, color, label } = kindMeta(booking.kind);
  // 티켓에 적힌 현지 시각 그대로 (lib/booking-time.ts).
  const startStr = formatBookingTime(booking.startAt, booking.localTime);
  // 항공: 공항 도착 권장 시각 — 국내선(같은 나라 두 공항) 1시간, 그 외 국제선 2시간 전
  const domestic = booking.kind === "flight" && isDomesticRoute(`${booking.title} ${booking.location ?? ""} ${booking.notes ?? ""}`);
  const airport =
    booking.kind === "flight" && !past
      ? airportBy(bookingIsoToInput(booking.startAt, booking.localTime).slice(11, 16), domestic)
      : null;
  const endStr = booking.endAt ? formatBookingEnd(booking.startAt, booking.endAt, booking.localTime) : null;
  const bag = past ? null : bigBagTip(booking);
  const cancel = todayISO ? freeCancelDaysLeft(booking, todayISO) : null;
  // 숙박 중 — "6/29박 · 체크아웃까지 24일" (한 달 살기에서 지금 몇 밤째인지)
  let stayProgress: string | null = null;
  // 숙소 카드에 몇 박인지 — 날짜 두 개를 빼 보지 않아도
  let nights = 0;
  if (booking.kind === "stay" && booking.endAt) {
    const inD = bookingIsoToInput(booking.startAt, booking.localTime).slice(0, 10);
    const outD = bookingIsoToInput(booking.endAt, booking.localTime).slice(0, 10);
    const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
    const total = day(outD) - day(inD);
    nights = total;
    if (todayISO && total > 1 && todayISO >= inD && todayISO < outD) {
      const left = day(outD) - day(todayISO);
      stayProgress = `숙박 중 · ${day(todayISO) - day(inD) + 1}/${total}박 · ${left === 1 ? "내일 체크아웃" : `체크아웃까지 ${left}일`}`;
    } else if (todayISO && total > 1 && todayISO === outD) {
      stayProgress = "오늘 체크아웃";
    }
  }

  return (
    // 카드 전체 탭 = 편집 (터치용). 키보드·스크린리더는 제목 버튼으로 — 카드에 role=button 을 주면
    // 안의 복사·지도·주소 버튼과 "버튼 안의 버튼" 이 되어 접근성 오류.
    <div
      onClick={onClick}
      data-past={past || undefined}
      data-find={`booking-${booking.id}`}
      className="data-[past]:[&>*]:opacity-90 pressable cursor-pointer text-left w-full p-4 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-line)] hover:border-[var(--color-line-2)] transition-colors flex gap-3"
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
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            aria-label={`${booking.title} 편집`}
            className="flex-1 min-w-0 min-h-10 line-clamp-2 text-left text-body text-[var(--color-text)] font-semibold"
          >
            {booking.title}
          </button>
          <span
            className="shrink-0 text-micro uppercase tracking-wider whitespace-nowrap max-[359px]:sr-only"
            style={{ color }}
          >
            {label}
          </span>
        </div>
        {/* 2줄: 시간. 단일 시작이면 한 chunk, 시작→종료면 wrap 허용해 좁은 폭에서도 깔끔. */}
        <div className="font-mono text-caption tracking-wider flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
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
          {nights > 0 && <span className="font-sans tracking-normal text-micro text-[var(--color-text-3)] whitespace-nowrap">{nights}박</span>}
        </div>
        {stayProgress && (
          <div className="text-micro font-semibold text-[var(--color-cyan)]">{stayProgress}</div>
        )}
        {airport && (
          <div className="text-micro text-[var(--color-text-3)]">
            공항 도착 권장 <span className="font-mono tabular-nums text-[var(--color-text-2)]">{airport.prevDay ? `전날 ${airport.time}` : airport.time}</span>
            <span className="text-[var(--color-text-4)]"> · {domestic ? "국내선 1시간 전" : "국제선 2시간 전"}</span>
          </div>
        )}
        {(booking.code || booking.location) && (
          // 코드 옆에 주소가 들어갈 자리가 없으면 아랫줄로 (긴 예약 번호 옆에서 한 글자만 남았음)
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0 text-micro text-[var(--color-text-3)]">
            {booking.code && (
              <CopyCode code={booking.code} />
            )}
            {booking.location && (
              <LocationLink location={booking.location} kind={booking.kind} className="min-w-0 flex-[1_1_7rem]" />
            )}
          </div>
        )}
        {/* 메모 — 좌석·무료 취소 기한·결제일처럼 적어 둔 걸 편집 창을 열지 않고도 (두 줄까지) */}
        {booking.notes && (
          <p className="text-micro text-[var(--color-text-3)] line-clamp-2 whitespace-pre-line break-words">{booking.notes}</p>
        )}
        {bag && <p className="text-micro text-[var(--color-text-2)]">{bag}</p>}
        {/* 메모에 적은 무료 취소 기한 — 한 달 살기는 숙소를 여러 곳 잡아 두고 마감 전에 정리 */}
        {cancel && (
          <div className={cn("text-micro font-semibold", cancel.left <= 7 ? "text-[var(--color-amber)]" : "text-[var(--color-text-2)]")}>
            무료 취소 마감 {cancel.left === 0 ? "오늘" : `D-${cancel.left}`} · {formatDayMarker(cancel.date)}
          </div>
        )}
        {/* 숙소·식당: 택시 기사에게 보여줄 주소 화면 */}
        {(booking.kind === "stay" || booking.kind === "activity") && booking.location && (
          <div className="flex flex-wrap items-center gap-2">
            <ShowAddressButton
              name={booking.title}
              address={booking.location}
              label={<><CarTaxiFront aria-hidden className="w-4 h-4 mr-1 shrink-0" />주소 크게</>}
              className="pressable tap-target self-start mt-1 px-2.5 h-8 rounded-[var(--radius-sm)] border border-[var(--color-line)] text-caption text-[var(--color-text-2)]"
            />
            {toMap}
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


// 다음 예약까지 남은 시간 (TripIt 카운트다운). 1분마다 갱신, 서버 렌더에선 숨김.
function NextBookingCountdown({ bookings, timezone }: { bookings: Booking[]; timezone: string }) {
  const now = useNowMinute();
  if (!now) return null;
  let best: { b: Booking; min: number } | null = null;
  for (const b of bookings) {
    const min = minutesUntilStart(b, timezone, now);
    if (min != null && (!best || min < best.min)) best = { b, min };
  }
  if (!best) return null;
  const { Icon, color } = kindMeta(best.b.kind);
  const verb = best.b.kind === "stay" ? "체크인" : best.b.kind === "activity" ? "예약" : "출발";
  return (
    <div
      role="status"
      className="flex items-center gap-3 px-3.5 py-3 rounded-[var(--radius-lg)] border"
      style={{
        borderColor: `color-mix(in oklab, ${color} 45%, var(--color-line))`,
        background: `color-mix(in oklab, ${color} 8%, var(--color-surface))`,
      }}
    >
      <span className="shrink-0" style={{ color }}>
        <Icon className="w-5 h-5" />
      </span>
      <div className="flex-1 min-w-0 text-body-s">
        <div className="font-semibold line-clamp-2">{best.b.title}</div>
        {/* 남은 시간은 제목 아래에 — 옆에 두면 긴 이름이 세 줄로 접혔음. 여섯 시간 넘게 남았으면 분은 군더더기.
            출발지 시간대가 다른 항공편은 몇 시간 어긋날 수 있어 "약" */}
        <div className="text-[var(--color-text-2)] tabular-nums">
          {verb}까지{" "}
          <span className="font-bold" style={{ color }}>
            약 {formatCountdown(best.min >= 360 && best.min < 1440 ? Math.round(best.min / 60) * 60 : best.min)}
          </span>
        </div>
      </div>
    </div>
  );
}
