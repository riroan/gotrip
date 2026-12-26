"use client";

// Today 탭 카드들 — 다음 일정·오늘 예약·위치 안내·하루 마무리·내일 미리보기·오늘 지출.
import { BookingDialog } from "./sheets";
import { CourseSuggest } from "./course-suggest";
import { courseFor } from "@/lib/day-courses";
import { FestivalLine } from "./festival-card";
import { areasIn, inAreas } from "@/lib/areas";
import { keepFree } from "@/lib/day-title";
import { useState } from "react";
import { shinkansenTip } from "@/lib/shinkansen";
import { arrivalItems, dutyItem, sameAs, withOwnTodos, wrapUpItems, type WrapUpItem } from "@/lib/wrap-up";
import { hasStayTonight } from "@/lib/stay-gaps";
import { airportBy, isDomesticRoute } from "@/lib/airports";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { formatDayMarker } from "@/lib/trip-helpers";
import { CarTaxiFront, Check, ChevronRight, Flower2, Footprints, House, Link2, Receipt, Repeat, ShoppingBasket, Star, TrainFront, Trash2, Wallet, X, MapPin } from "lucide-react";
import { lastTrain } from "@/lib/last-train";
import { CHECKOUT_KEY, DOOR_KEY, WIFI_KEY, cashOnly, closesBeforeEnd, fitHours, garbageOn, irregularClosed, minutesToClose, museumMaybeClosed, needsReservation, noHoursThatDay, noteValue, reservationOpens, openHours, outsideHours, parseGarbage, parseRoutines } from "@/lib/weekday-notes";
import { shutLabel, shutOn } from "@/lib/year-end";
import { weekRecap } from "@/lib/week-recap";
import { SAKURA_FORECAST_URL, sakuraOn } from "@/lib/sakura";
import { moveInfo, stayHomeOn, withinReach } from "@/lib/day-hops";
import { holidayOn, holidaysIn } from "@/lib/holidays";
import { WeatherIcon } from "@/components/weather-icon";
import { type GeolocationStatus } from "@/lib/hooks/use-geolocation";
import { useQueryClient } from "@tanstack/react-query";
import {
  makeOptimisticId,
  savedItemId, tripKey, useLayoutMutation, useRemoveDayItem, useUpdateDayItem, useUpdatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { useToast } from "@/lib/toast";
import { useUpdateChecklist } from "@/lib/hooks/trip-data/checklist";
import { restoreItems, toLayout } from "@/lib/trip-layout";
import { cn, safeHttpUrl } from "@/lib/utils";
import { useTripWeather } from "@/lib/hooks/use-weather";
import { nearestWithin, regionOn } from "@/lib/weather-regions";
import { isIndoor, isOutdoor, isSunny, isWet, dryDay, tempChange } from "@/lib/weather";
import { haptic } from "@/lib/haptic";
import { budgetStatus, cashSpent, defaultCurrency, formatMoney, isTaxFreeCandidate, totalsByCurrency } from "@/lib/money";
import { useKrwRates } from "@/lib/hooks/use-fx";
import { totalInKrw } from "@/lib/fx";
import { bookingEventsOn, bookingIsoToInput, formatCountdown, freeCancelDaysLeft, dueTime, isMovingDay, placeBooking, reservedFor, tripHour, wallClockNow } from "@/lib/booking-time";
import { localDateIn } from "@/lib/hooks/use-trip-local-date";
import { HotelIcon, PlaneIcon, ReserveIcon, TrainIcon } from "./booking-icons";
import { CopyCode, LocationLink } from "./copy-code";
import { ShowAddressButton } from "./show-address";
import { computeItemTimeState, stayMinutes } from "./plan-view-helpers";
import { nearEnd } from "@/lib/not-yet";
import { appleDirectionsUrl, canNavigate, googleDirectionsUrl } from "./directions-menu";
import { garbageCity, isOsaka, lastPickups, noPickup } from "@/lib/garbage";
import { GarbageSheet } from "./garbage-lookup";
import { departAt, lateBy, leaveHint, minutesLabel } from "@/lib/day-plan";
import { delayedTimes, useDelayDay } from "./use-delay-day";
import { placeLabel } from "@/lib/place-label";
import { mergeByTime } from "@/lib/time-order";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";

// 오늘의 예약 이벤트 (TripIt 처럼 "오늘" 화면에 항공·숙소를 함께). Booking 탭에 따로 가지
// 않아도 출발·체크인 시각과 예약번호(탭하면 복사)가 바로 보이게.
export function TodayBookings({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const now = useNowMinute();
  const date = trip.days[todayIdx]?.date.slice(0, 10);
  if (!date) return null;
  const events = bookingEventsOn(trip.bookings, date);
  if (events.length === 0) return null;
  const moving = isMovingDay(events);
  const wall = now && wallClockNow(trip.timezone, now);
  const left = (time: string) => (wall ? (Date.parse(`${date}T${time}:00Z`) - Date.parse(`${wall.slice(0, 16)}:00Z`)) / 60_000 : null);
  const all = events.map((e) => {
    const min = left(e.time);
    // 끝 시각이 지나면, 안 적었으면 두 시간 지나면 끝난 것으로. 체크인은 늦게 가도 되니 빼고, 떠난 열차·비행기는 조금만 지나도
    const till = e.booking.kind === "activity" && e.booking.endAt ? bookingIsoToInput(e.booking.endAt, e.booking.localTime) : null;
    const late = e.label === "출발" ? 20 : e.label === "체크아웃" ? 60 : 120;
    return { ...e, min, over: min != null && e.label !== "체크인" && (till ? wall! >= till : min < -late) };
  });
  // 끝난 건 아래로 — 공항 가는 길에 아침 체크아웃·지나간 열차보다 비행기가 먼저 보이게
  const rows = [...all.filter((r) => !r.over), ...all.filter((r) => r.over)];
  return (
    <ul className="mb-4 grid grid-cols-1 gap-2" aria-label="오늘의 예약">
      {rows.map(({ booking, label, time, min, over }) => {
        // 곧 갈 식당·체험·열차 — 몇 분 남았는지와 가는 길 ("신오사카 → 도쿄" 는 타는 곳까지)
        const soon = min != null && min > 0 && min <= 90 && label !== "도착" && (booking.kind === "activity" || booking.kind === "transport");
        const goal = soon ? booking.location?.split(/\s*(?:→|->|➔|⇒)\s*/)[0].trim() : null;
        const Icon =
          booking.kind === "flight" ? PlaneIcon : booking.kind === "stay" ? HotelIcon : booking.kind === "activity" ? ReserveIcon : TrainIcon;
        const color =
          booking.kind === "flight"
            ? "var(--color-cyan)"
            : booking.kind === "stay"
              ? "var(--color-violet)"
              : booking.kind === "activity"
                ? "var(--color-danger)"
                : "var(--color-amber)";
        return (
          <li
            key={`${booking.id}-${label}`}
            // 끝난 예약은 옅게 — 저녁에도 아침 체크아웃이 맨 위에서 할 일처럼 보이지 않게
            className={cn("min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]", over && "opacity-60")}
          >
            <span
              aria-hidden
              className="shrink-0 w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center"
              style={{ background: `color-mix(in oklab, ${color} 18%, transparent)`, color }}
            >
              <Icon className="w-4 h-4" />
            </span>
            <div className="flex-1 min-w-0">
              {/* 제목 자리가 9rem 도 안 되면 시각 아랫줄로 */}
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono font-semibold tabular-nums text-body-s">
                  {time}
                </span>
                <span className="shrink-0 whitespace-nowrap text-micro font-semibold" style={{ color }}>
                  {label}
                </span>
                <span className="min-w-0 flex-[1_1_9rem] line-clamp-2 text-body-s">{booking.title}</span>
              </div>
              {soon && <div className="mt-0.5 text-micro font-semibold text-[var(--color-amber)] tabular-nums">{formatCountdown(min)} 남음</div>}
              {/* 오늘 비행기 출발 — 공항 도착 권장 시각 (국내선 1시간·국제선 2시간 전) */}
              {booking.kind === "flight" && label === "출발" && !(wall && wall > `${date}T${time}`) && (() => {
                const by = airportBy(time, isDomesticRoute(`${booking.title} ${booking.location ?? ""}`));
                const toGo = by && !by.prevDay ? left(by.time) : null;
                return by ? (
                  <div className="mt-0.5 text-micro font-semibold text-[var(--color-amber)]">
                    {/* 새벽 출발이면 권장 시각은 어젯밤 — 오늘 밤으로 읽히지 않게 */}
                    공항 {by.prevDay ? `어젯밤 ${by.time}` : `${by.time}까지`}
                    {toGo != null && toGo > 0 && toGo <= 360 && <span className="tabular-nums"> · {formatCountdown(toGo)} 남음</span>}
                  </div>
                ) : null;
              })()}
              {/* 숙소 옮기는 날 — 체크아웃과 다음 체크인 사이 빈 시간의 짐 */}
              {moving && booking.kind === "stay" && label === "체크아웃" && (
                <div className="mt-0.5 text-micro text-[var(--color-amber)]">
                  체크인 전까지 짐은 숙소에 맡기거나 역 코인로커{trip.timezone === "Asia/Tokyo" ? "(コインロッカー)" : ""}에
                </div>
              )}
              {(booking.code || booking.location) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 min-w-0 text-micro text-[var(--color-text-3)]">
                  {booking.code && <CopyCode code={booking.code} />}
                  {booking.location && <LocationLink location={booking.location} kind={booking.kind} className="min-w-0 flex-[1_1_7rem]" />}
                </div>
              )}
              {/* 메모 — 좌석·체크인 방법(열쇠 보관함)처럼 그 순간 필요한 것 */}
              {booking.notes && label !== "체크아웃" && label !== "도착" && (
                <div className="mt-0.5 text-micro text-[var(--color-text-3)] line-clamp-2 break-words">{booking.notes}</div>
              )}
            </div>
            {goal && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=${encodeURIComponent(goal)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${booking.title} 길찾기`}
                className="pressable shrink-0 h-10 px-3 inline-flex items-center rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-caption font-semibold text-[var(--color-app)]"
              >
                길찾기
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// 위치 권한 거부 복구 안내 (TODOS P3 eng-review T1). iOS Safari 는 한 번 거부하면 다시 묻지
// 않고 설정 앱 경로도 찾기 어려움 → 경로를 텍스트로 안내 (설정 앱 딥링크는 웹에서 불가).
// 신호 문제(unavailable)는 재시도 버튼만.
export function LocationNotice({
  status,
  onRetry,
}: {
  status: GeolocationStatus;
  onRetry: () => void;
}) {
  // 위치를 일부러 끈 사람도 있으니 닫을 수 있게 (이 기기에 기억, 권한이 다시 켜지면 상관없음)
  const [dismissed, setDismissed] = useLocalStorageString("gotrip:loc-notice-dismissed");
  if (status !== "denied" && status !== "unavailable") return null;
  if (dismissed === "1") return null;
  const denied = status === "denied";
  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-amber)_40%,var(--color-line))] bg-[color-mix(in_oklab,var(--color-amber)_8%,var(--color-surface))]"
    >
      <MapPin aria-hidden className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-amber)]" />
      <div className="flex-1 min-w-0 text-caption leading-relaxed">
        {denied ? (
          <>
            <p className="font-semibold text-[var(--color-text)]">위치 권한이 꺼져 있어</p>
            {/* 설정 경로는 접어 둠 — 작은 화면에서 일정보다 안내가 더 크게 보이지 않게 */}
            <details className="mt-0.5 text-[var(--color-text-3)]">
              <summary className="cursor-pointer py-2 text-[var(--color-amber)]">켜는 방법</summary>
              <p className="mt-1">
                설정 앱 → 개인정보 보호 및 보안 → 위치 서비스 → Safari 웹 사이트 → &lsquo;앱을 사용하는
                동안&rsquo; 으로 바꾼 뒤 다시 시도해줘.
              </p>
            </details>
          </>
        ) : (
          <p className="text-[var(--color-text-2)]">현재 위치를 잡지 못했어 (실내·지하에서 자주 발생)</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="pressable tap-target shrink-0 text-caption font-semibold text-[var(--color-amber)] px-1.5 h-7 rounded-[var(--radius-sm)] hover:bg-[var(--color-elevated)]"
      >
        다시 시도
      </button>
      <button
        type="button"
        onClick={() => setDismissed("1")}
        aria-label="위치 안내 닫기"
        className="pressable tap-target shrink-0 -mr-1 w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)]"
      >
        <X aria-hidden className="w-4 h-4" />
      </button>
    </div>
  );
}

/** 지금 있을 곳, 없으면 다음에 갈 곳 */
function nextItem(trip: TripDetail, day: TripDetail["days"][number], now: Date) {
  let found: { item: (typeof day.items)[number]; state: "now" | "upcoming" } | null = null;
  for (const [i, item] of day.items.entries()) {
    if (item.visitedAt) continue;
    const state = computeItemTimeState(item.startTime, stayMinutes(day.items, i), day.date, now, trip.timezone);
    // 시각 없는 일정이 앞에 남아 있어도, 정한 시각이 지금인 일정이 먼저
    if (state === "now") return { item, state };
    if (state !== "past") found ??= { item, state };
  }
  return found;
}


// 다음 일정 카드 (Citymapper·Google 지도 내비 카드처럼) — 오늘 일정 중 아직 안 끝났고
// 다녀왔어 표시도 안 한 첫 항목. 현재 위치를 알면 거리·도보 시간, 그리고 큰 길찾기 버튼.
export function NextUp({
  trip,
  todayIdx,
  now,
  userLocation,
  locating,
  onRecordExpense,
}: {
  trip: TripDetail;
  todayIdx: number;
  now: Date;
  userLocation: { lat: number; lng: number } | null;
  /** 위치를 재는 중 — 거리 줄 자리를 미리 잡아 둠 (늦게 끼어들며 '다녀왔어' 버튼을 밀었음) */
  locating?: boolean;
  /** '다녀왔어' 직후 토스트에서 — 장소 이름을 메모로 경비 기록 */
  onRecordExpense?: (memo: string, category: string) => void;
}) {
  const updateItem = useUpdateDayItem(trip.id);
  const moveItem = useMoveItem(trip);
  const delayDay = useDelayDay(trip);
  const { show } = useToast();
  const day = trip.days[todayIdx];
  const rain = useTripWeather(trip)[day?.date.slice(0, 10) ?? ""]?.rain;
  if (!day) return null;
  const found = nextItem(trip, day, now);
  if (!found) return null;
  const foundItem = found.item;
  const place = trip.places.find((p) => p.id === foundItem.placeId);
  if (!place) return null;
  const ev = placeBooking(trip.bookings, day.date.slice(0, 10), [place.name, place.alias]);
  const nowHHmm = wallClockNow(trip.timezone, now)?.slice(11, 16) ?? "";
  const km = userLocation ? haversineKm(userLocation, place) : null;
  const walk = km != null ? walkMinutes(km) : null;
  // 지금 나가도 늦으면 — 도착할 시각에 맞춰 남은 일정을 한꺼번에 (예약한 곳이면 말만)
  const shut = shutOn(place, day.date.slice(0, 10));
  const lateMin = nowHHmm && !shut ? lateBy(dueTime(foundItem.startTime, ev?.time, nowHHmm), stayMinutes(day.items, day.items.indexOf(foundItem)) ?? 60, nowHHmm, km) : null;
  const lateTo = lateMin == null || ev ? null : (delayedTimes(trip, day, lateMin, nowHHmm).list.find(([id]) => id === foundItem.id)?.[1] ?? null);
  const linkClass =
    "pressable shrink-0 px-3 h-11 inline-flex items-center justify-center whitespace-nowrap rounded-[var(--radius-md)] text-caption font-semibold";
  // 휴무(메모)·휴관일 듯(미술관 월요일)일 때 — 문 여는 가장 가까운 뒷날로 미루기 (헛걸음하기 전에)
  const openIdx = trip.days.findIndex((d, i) => {
    const iso = d.date.slice(0, 10);
    return i > todayIdx && withinReach(trip, place, iso) && !shutOn(place, iso) && !(trip.timezone === "Asia/Tokyo" && museumMaybeClosed(place, iso));
  });
  const postpone =
    openIdx > 0 ? (
      <button
        type="button"
        onClick={() => moveItem(foundItem.id, todayIdx, openIdx, `${placeLabel(place)} — 휴무라 Day ${openIdx + 1} 로 미뤘어`)}
        className="pressable tap-target shrink-0 px-1 text-micro text-[var(--color-cyan)]"
      >
        Day {openIdx + 1} 로 미루기
      </button>
    ) : null;
  return (
    <section
      aria-label="다음 일정"
      className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_6%,var(--color-surface))] p-3.5"
    >
      <div className="flex items-baseline gap-2 text-micro font-mono font-bold tracking-wider text-[var(--color-cyan)]">
        {found.state === "now" ? "지금" : "다음"}
        {found.item.startTime && <span className="tabular-nums">{found.item.startTime}</span>}
      </div>
      <div className="mt-1 text-title font-bold line-clamp-2 leading-snug">{placeLabel(place)}</div>
      {/* 오늘 이 장소의 식당·체험 예약 — 도착해서 말할 예약 시각·번호를 바로 */}
      {(() => {
        if (!ev) return null;
        const st = foundItem.startTime;
        return (
          <div className="mt-0.5 flex items-center gap-2 text-caption font-semibold text-[var(--color-cyan)]">
            <span className="flex-1 min-w-0">
              예약 {ev.time}
              {ev.booking.code && (
                <>
                  {" · "}
                  <span className="inline-block">예약번호 {ev.booking.code}</span>
                </>
              )}
            </span>
            {found.state === "upcoming" && st !== ev.time && ev.time > nowHHmm && (
              <button
                type="button"
                onClick={() => {
                  haptic();
                  updateItem.mutate({ id: foundItem.id, startTime: ev.time });
                  show({
                    variant: "success",
                    title: `${placeLabel(place)} — ${ev.time} 로 맞췄어`,
                    action: { label: "되돌리기", onClick: () => updateItem.mutate({ id: foundItem.id, startTime: st }) },
                  });
                }}
                className="pressable tap-target shrink-0 px-1 tabular-nums underline decoration-dotted underline-offset-2"
              >
                {ev.time} 로 맞추기
              </button>
            )}
          </div>
        );
      })()}
      {shutOn(place, day.date.slice(0, 10)) ? (
        <div role="status" className="mt-0.5 flex items-center gap-2 text-caption font-semibold text-[var(--color-danger)]">
          <span className="flex-1 min-w-0">{shutLabel(place, day.date.slice(0, 10)).replace("이 날은 휴무", "오늘은 휴무일 수 있어")}</span>
          {postpone}
        </div>
      ) : (
        trip.timezone === "Asia/Tokyo" &&
        museumMaybeClosed(place, day.date.slice(0, 10)) && (
          <div role="status" className="mt-0.5 flex items-center gap-2 text-caption font-semibold text-[var(--color-amber)]">
            <span className="flex-1 min-w-0">미술관·박물관은 오늘 휴관일 수 있어 — 가기 전에 확인</span>
            {postpone}
          </div>
        )
      )}
      {/* 영업시간에 오늘 요일이 없음 ("화~일 11-21" 의 월요일) */}
      {noHoursThatDay(place.notes, day.date.slice(0, 10)) && !shutOn(place, day.date.slice(0, 10)) && (
        <div role="status" className="mt-0.5 flex items-center gap-2 text-caption font-semibold text-[var(--color-amber)]">
          <span className="flex-1 min-w-0">오늘 요일엔 영업시간이 없어 — 쉬는 날일 수 있어</span>
        </div>
      )}
      {irregularClosed(place.notes) && (
        <div role="status" className="mt-0.5 text-caption font-semibold text-[var(--color-amber)]">
          부정기 휴무(不定休) — 가기 전에 SNS·구글 지도로 오늘 여는지 확인
        </div>
      )}
      {/* 현금만 받는 곳 — 지갑 카드에 넣은 현금이 있으면 남은 금액도 */}
      {cashOnly(place.notes) && (() => {
        const cur = defaultCurrency(trip.timezone);
        const left = trip.walletCashIn == null ? null : trip.walletCashIn - cashSpent(trip.expenses, cur);
        return (
          <div role="status" className="mt-0.5 text-caption font-semibold text-[var(--color-amber)]">
            현금만 받는 곳{left != null ? ` — 지갑 남은 현금 ${formatMoney(left, cur)}` : " — 현금 챙기기"}
          </div>
        );
      })()}
      {/* 메모의 영업시간 — 지금 닫혀 있거나 1시간 안에 닫으면 (일본은 20–21시 마감 많음) */}
      {(() => {
        const wall = wallClockNow(trip.timezone, now)?.slice(11, 16);
        // 쉬는 날이면 시각을 맞춰도 소용없음 — 위의 휴무 줄만
        if (!wall || shutOn(place, day.date.slice(0, 10)) || openHours(place.notes, day.date.slice(0, 10)).length === 0) return null;
        // 시작 시각이 아직이면 그 시각 기준, 아니면 지금 기준
        const st = foundItem.startTime;
        const at = st && st > wall ? st : wall;
        const out = outsideHours(place.notes, at, day.date.slice(0, 10));
        // 아침에 보면 '아직 안 열었어' 가 맞는 말
        const first = Math.min(...openHours(place.notes, day.date.slice(0, 10)).map((r) => r.open));
        const beforeOpen =
          +at.slice(0, 2) * 60 + +at.slice(3, 5) < first
            ? `${String(Math.floor(first / 60)).padStart(2, "0")}:${String(first % 60).padStart(2, "0")}`
            : null;
        const left = minutesToClose(place.notes, at, day.date.slice(0, 10));
        // 1시간 안에 닫거나, 머무는 시간을 다 못 채우면
        const stay = at === wall ? 0 : (foundItem.durationMin ?? 0); // 이미 도착 시각이 지났으면 남은 체류는 모름
        if (!out && (left == null || left > Math.max(60, stay))) return null;
        // 아직 안 간 일정이면 맞는 시각으로 한 번에 (지금보다 이른 시각은 안 권함)
        const fit = st && st > wall ? fitHours(place.notes, st, foundItem.durationMin, day.date.slice(0, 10)) : null;
        return (
          <div role="status" className="mt-0.5 flex items-center gap-2 text-caption font-semibold text-[var(--color-amber)]">
            <span className="flex-1 min-w-0">
            {out && at === wall && beforeOpen != null ? `아직 안 열었어 — ${beforeOpen} 에 열어` : out ? `${at === wall ? "지금은" : `${at} 엔`} 닫혀 있어 — ${out}` : left! > 60 ? `닫기까지 ${left}분 — 머무는 ${stay}분보다 짧아` : `${at === wall ? "곧 닫아" : `${at} 도착이면 곧 닫아`} — ${left}분 남음`}
            </span>
            {fit && st && fit > wall && (
              <button
                type="button"
                onClick={() => {
                  haptic();
                  updateItem.mutate({ id: foundItem.id, startTime: fit });
                  show({
                    variant: "success",
                    title: `${placeLabel(place)} — ${fit} 로 맞췄어`,
                    action: { label: "되돌리기", onClick: () => updateItem.mutate({ id: foundItem.id, startTime: st }) },
                  });
                }}
                className="pressable tap-target shrink-0 px-1 tabular-nums text-[var(--color-cyan)]"
              >
                {fit} 로 맞추기
              </button>
            )}
          </div>
        );
      })()}
      {/* 야외(공원·정원)인데 그 시각에 비 — 시간을 비 전·후로 옮길지 */}
      {rain && isOutdoor(place) &&
        (!found.item.startTime || (Number(found.item.startTime.slice(0, 2)) >= rain.from && Number(found.item.startTime.slice(0, 2)) <= rain.to)) && (
          <div className="mt-0.5 text-caption text-[var(--color-cyan)]">
            야외인데 비 {rain.from}–{rain.to + 1}시 — 그 전·후로 가거나 우산
          </div>
        )}
      {km == null && locating && place.lat != null && (
        <div className="mt-0.5 text-caption text-[var(--color-text-4)] font-mono">여기서 …</div>
      )}
      {km != null && (
        <div className="mt-0.5 text-caption text-[var(--color-text-3)] font-mono tabular-nums">
          여기서 {formatKm(km)}
          {walk != null && <> · 도보 약 {walk}분</>}
        </div>
      )}
      {lateMin != null && (
        <div role="status" className="mt-1 flex items-center gap-1.5 text-caption font-semibold text-[var(--color-amber)]">
          <Footprints aria-hidden className="w-4 h-4 shrink-0" />
          <span className="flex-1 min-w-0">지금 나가도 {minutesLabel(lateMin)}쯤 늦어</span>
          {lateTo && (
            <button type="button" onClick={() => delayDay(day.id, lateMin)} className="pressable tap-target shrink-0 px-1 tabular-nums text-[var(--color-cyan)]">
              {lateTo} 로 늦추기
            </button>
          )}
        </div>
      )}
      {lateMin == null && !shut && found.state === "upcoming" && (() => {
        const h = nowHHmm ? leaveHint(dueTime(foundItem.startTime, ev?.time, nowHHmm), nowHHmm, km) : null;
        if (!h) return null;
        return (
          <div role="status" className={cn("mt-1 flex items-center gap-1.5 text-caption font-semibold", h.kind === "at" ? "text-[var(--color-text-2)]" : "text-[var(--color-amber)]")}>
            <Footprints aria-hidden className="w-4 h-4 shrink-0" />
            {h.kind === "at" ? `${h.time} 쯤 나가면 돼` : h.kind === "now" ? "슬슬 나갈 시간이야" : `지금 나가도 ${h.min >= 60 ? `${Math.round(h.min / 60)}시간` : `${h.min}분`}쯤 늦어`}
          </div>
        );
      })()}
      {/* 도착하면 여기서 바로 "다녀왔어" → 카드가 다음 일정으로 넘어감 */}
      <button
        type="button"
        onClick={() => {
          haptic();
          updateItem.mutate({ id: foundItem.id, visitedAt: new Date().toISOString() });
          // 계산한 자리에서 바로 — 맛집·카페는 식비, 관광지는 관광
          if (onRecordExpense && place.category !== "stay") {
            const cat = place.category === "cafe" ? "food" : place.category === "food" || place.category === "sight" ? place.category : "etc";
            show({
              variant: "success",
              title: `${placeLabel(place)} 다녀옴`,
              duration: 5000,
              action: { label: "쓴 돈 기록", onClick: () => onRecordExpense(placeLabel(place), cat) },
            });
          }
        }}
        className="pressable mt-3 w-full h-10 rounded-[var(--radius-md)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-caption font-semibold"
      >
        <Check aria-hidden className="inline w-4 h-4 mr-1 align-[-0.15em]" />다녀왔어 — 다음으로
      </button>
      {/* 한 줄에 — 전엔 세 줄로 쌓여 카드가 화면 절반을 차지했음 */}
      <div className="mt-2 flex flex-wrap gap-2">
        {canNavigate(place) && (
          <>
            <a
              href={googleDirectionsUrl(place, "transit")}
              target="_blank"
              rel="noopener noreferrer"
              className={`${linkClass} grow-[2] bg-[var(--color-cyan)] text-[var(--color-app)]`}
            >
              <TrainFront aria-hidden className="w-4 h-4 mr-1" />Google 지도
            </a>
            <a
              href={appleDirectionsUrl(place, "transit")}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Apple 지도로 길찾기"
              className={`${linkClass} grow bg-[var(--color-elevated)] border border-[var(--color-line)]`}
            >
              Apple
            </a>
          </>
        )}
        {/* 택시·길 물어볼 때 — 현지어 이름·주소를 화면 가득 */}
        <ShowAddressButton
          name={place.name}
          address={place.address}
          label={
            <>
              <CarTaxiFront aria-hidden className="w-4 h-4 mr-1 shrink-0" />
              <span aria-hidden>{canNavigate(place) ? "주소" : "주소 크게 보기"}</span>
              <span className="sr-only">주소 크게 보기</span>
            </>
          }
          className={`${linkClass} grow border border-[var(--color-line)] text-[var(--color-text-2)]`}
        />
        {/* 저장해 둔 링크(메뉴·예약·블로그) — 현장에서 바로 */}
        {safeHttpUrl(place.link) && (
          <a
            href={safeHttpUrl(place.link)!}
            target="_blank"
            rel="noopener noreferrer"
            className={`${linkClass} grow border border-[var(--color-line)] text-[var(--color-text-2)]`}
          >
            <Link2 aria-hidden className="w-4 h-4 mr-1 shrink-0" />저장한 링크
          </a>
        )}
      </div>
    </section>
  );
}

// 오늘 일정을 다 다녀왔으면 마무리 카드 — 몇 곳·평균 별점·이동 거리 (Polarsteps 식 하루 요약).
export function DayDone({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const day = trip.days[todayIdx];
  if (!day || day.items.length === 0 || day.items.some((it) => !it.visitedAt)) return null;
  const rated = day.items.filter((it) => it.rating != null);
  const avg = rated.length ? rated.reduce((s, it) => s + it.rating!, 0) / rated.length : null;
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  let km = 0;
  for (let i = 1; i < day.items.length; i++) {
    const a = placeById.get(day.items[i - 1].placeId);
    const b = placeById.get(day.items[i].placeId);
    km += (a && b && haversineKm(a, b)) || 0;
  }
  const best = rated.length
    ? rated.reduce((m, it) => (it.rating! > m.rating! ? it : m), rated[0])
    : null;
  const bestPlace = best ? placeById.get(best.placeId) : null;
  return (
    <section
      aria-label="오늘 일정 완료"
      className="mb-4 rounded-[var(--radius-lg)] border border-[color-mix(in_oklab,var(--color-ok)_45%,var(--color-line))] bg-[color-mix(in_oklab,var(--color-ok)_8%,var(--color-surface))] p-3.5"
    >
      <div className="text-title font-bold">오늘 일정 끝!</div>
      <div className="mt-1 text-caption text-[var(--color-text-2)] font-mono tabular-nums">
        {day.items.length}곳
        {avg != null && <> · 평균 <Star aria-hidden className="inline w-3 h-3 fill-current align-[-0.1em] text-[var(--color-amber)]" />{avg.toFixed(1)}</>}
        {km >= 0.05 && <> · {formatKm(km)}</>}
      </div>
      {bestPlace && best!.rating! >= 4 && (
        <div className="mt-1 text-caption text-[var(--color-text-3)] truncate">
          오늘의 최고: {placeLabel(bestPlace)} <Star aria-hidden className="inline w-3 h-3 fill-current align-[-0.1em] text-[var(--color-amber)]" />{best!.rating}
        </div>
      )}
    </section>
  );
}

// 날짜 미정 장소를 그날 끝에 넣기 (근처 저장한 곳·내일 미리보기).
// 서버의 layout 은 항목을 지우지 않음 → 되돌리기는 저장을 보류했다가 토스트가 닫힐 때 저장
// (Plan 의 removeFromDay 와 같은 방식).
export function useAddToDay(trip: TripDetail | { id: number }) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const removeItem = useRemoveDayItem(trip.id);
  const { show } = useToast();
  return (placeId: number, dayIdx: number, title: string, startTime: string | null = null) => {
    const prev = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? ("days" in trip ? trip : null);
    if (!prev) return;
    const tempId = makeOptimisticId();
    const fresh = { id: tempId, placeId, order: 0, startTime, durationMin: null, memo: null, visitedAt: null, rating: null };
    const withItem = (cur: TripDetail): TripDetail => ({
      ...cur,
      days: cur.days.map((d, i) =>
        i === dayIdx
          ? {
              ...d,
              items: (startTime ? mergeByTime([fresh], d.items) : [...d.items, fresh]).map((it, j) => ({ ...it, order: j })),
            }
          : d,
      ),
    });
    // 바로 저장 — 예전엔 토스트(5초)가 닫힐 때 저장해서 그 전에 앱을 닫으면 사라졌음
    const next = withItem(prev);
    qc.setQueryData(tripKey(trip.id), next);
    const saved = layoutMut.mutateAsync(toLayout(next)).catch(() => null); // 실패 토스트는 훅이 띄움
    haptic();
    show({
      variant: "success",
      title,
      duration: 5000,
      action: {
        label: "되돌리기",
        onClick: async () => {
          const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? next;
          qc.setQueryData(tripKey(trip.id), {
            ...cur,
            days: cur.days.map((d, i) => (i === dayIdx ? { ...d, items: d.items.filter((it) => it.id !== tempId && it.id !== savedItemId(tempId)) } : d)),
          });
          // layout 저장은 빠진 항목을 지우지 않음 — 저장이 끝나 진짜 id 가 생기면 그 항목을 뺌
          await saved;
          await qc.refetchQueries({ queryKey: tripKey(trip.id) });
          const id = savedItemId(tempId);
          if (id) removeItem.mutate(id);
        },
      },
    });
  };
}

// 내일 미리보기 — 저녁에 탭 전환 없이 내일 첫 일정·장소 수 확인.
// 기존 Day 항목을 다른 날 끝으로 — 기존 항목(id 있음)이라 layout 으로 바로 저장하고 되돌리기도 layout
export function useMoveItem(trip: TripDetail | { id: number }) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const updateItem = useUpdateDayItem(trip.id);
  const { show } = useToast();
  return (askedId: number, fromIdx: number, toIdx: number, title: string, startTime?: string) => {
    const prev = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? ("days" in trip ? trip : null);
    // 알림이 떠 있는 사이 서버에 저장돼 임시 id 가 진짜 id 로 바뀌었을 수 있음
    const itemId = savedItemId(askedId) ?? askedId;
    const old = prev?.days[fromIdx]?.items.find((it) => it.id === itemId);
    if (!prev || !old || !prev.days[toIdx]) return;
    const item = startTime ? { ...old, startTime } : old;
    const apply = (next: TripDetail) => {
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
    };
    apply({
      ...prev,
      days: prev.days.map((d, i) =>
        i === fromIdx
          ? { ...d, items: d.items.filter((it) => it.id !== itemId).map((it, j) => ({ ...it, order: j })) }
          : i === toIdx
            ? { ...d, items: (item.startTime ? mergeByTime([item], d.items) : [...d.items, item]).map((it, j) => ({ ...it, order: j })) }
            : d,
      ),
    });
    // layout 저장은 자리만 — 시각은 따로
    if (startTime && startTime !== old.startTime) updateItem.mutate({ id: itemId, startTime });
    haptic();
    show({
      variant: "success",
      title,
      action: {
        label: "되돌리기",
        onClick: () => {
          const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? prev;
          const id = savedItemId(itemId) ?? itemId;
          const was = (d: TripDetail["days"][number]) => ({ ...d, items: d.items.map((it) => (it.id === itemId ? { ...it, id } : it)) });
          apply({ ...cur, days: restoreItems(cur.days, [was(prev.days[fromIdx]), was(prev.days[toIdx])], new Set([id])) });
          if (startTime && startTime !== old.startTime) updateItem.mutate({ id, startTime: old.startTime });
        },
      },
    });
  };
}

const mins = (t: string) => { const [h, m] = t.split(":"); return (Number(h) || 0) * 60 + (Number(m) || 0); };

// 빈 날이 맑으면 날짜 미정 야외(공원·정원), 비면 실내(미술관·수족관), 흐리면 숙소에서 가까운 곳 중 하나 넣기
export function EmptyDaySuggest({ trip, dayIdx, word, now, className = "mt-1.5 mb-2" }: { trip: TripDetail; dayIdx: number; word: "오늘" | "내일"; /** 오늘일 때 — 서버가 그린 시각과 같아야 처음에 안 깜빡임 */ now?: Date; className?: string }) {
  const addToDay = useAddToDay(trip);
  const allWeather = useTripWeather(trip);
  const day = trip.days[dayIdx];
  if (!day || day.items.length > 0) return null;
  // 이름만 적어 둔 날 — 그 코스
  if (courseFor(day.title)) return <CourseSuggest trip={trip} dayIdx={dayIdx} word={word} now={now} className={className} />;
  // 쉬기로 한 날·당일치기 날엔 권하지 않음
  if (keepFree(day.title)) return null;
  const date = day.date.slice(0, 10);
  const weather = allWeather[date];
  // 오늘 제안은 오후 5시 전까지만 (그 뒤엔 '오늘 못 간 곳' 카드가 나오는 시간), 지금 문 닫은 곳은 빼고
  const wall = now ? wallClockNow(trip.timezone, now)?.slice(11, 16) : undefined;
  if (wall && wall >= "17:00") return null;
  const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
  const areas = areasIn(day.title);
  const pool = trip.places.filter(
    (p) =>
      !assigned.has(p.id) &&
      p.category !== "stay" &&
      // '우에노 쪽' 이라고 적은 날이면 그 동네 것만
      (areas.length === 0 || inAreas(p, areas) != null) &&
      !(wall && outsideHours(p.notes, wall, date)) &&
      withinReach(trip, p, date) &&
      !shutOn(p, date) &&
      !(trip.timezone === "Asia/Tokyo" && museumMaybeClosed(p, date)),
  );
  const byWeather = isSunny(weather) ? pool.filter(isOutdoor) : isWet(weather) ? pool.filter(isIndoor) : [];
  const sunny = byWeather.length > 0 && isSunny(weather);
  // 날씨에 딱 맞는 게 없거나 흐린 날 — 비 오는 날 야외만 빼고 숙소에서 가까운 순
  const home = stayHomeOn(trip, date);
  const far = (p: (typeof pool)[number]) => (home && haversineKm(home, p)) ?? 0;
  const fit = byWeather.length > 0 ? byWeather : pool.filter((p) => !(isWet(weather) && isOutdoor(p))).sort((a, b) => far(a) - far(b));
  // 귀국 날엔 날씨와 상관없이 '아무 데나' 권하지 않음
  if (byWeather.length === 0 && dayIdx === trip.days.length - 1) return null;
  // 담아 둔 곳이 다 떨어졌으면 아직 안 간 동네 코스 (비 오는 날은 빼고)
  if (fit.length === 0) return isWet(weather) || day.title ? null : <CourseSuggest trip={trip} dayIdx={dayIdx} word={word} now={now} className={className} />;
  const first = fit[0];
  return (
    <div className={cn("flex items-center gap-2 text-micro text-[var(--color-text-2)]", className)}>
      <span className="min-w-0 truncate">
        {byWeather.length > 0 ? `${word} ${sunny ? "맑음" : "비"} — 날짜 미정 ${sunny ? "야외" : "실내"}` : "날짜 미정"} {fit.length}곳
        {fit.length > 1 && ` (${fit.slice(1, 3).map((p) => placeLabel(p)).join(" · ")}${fit.length > 3 ? " …" : ""})`}
      </span>
      <button
        type="button"
        onClick={() => addToDay(first.id, dayIdx, `${placeLabel(first)} — ${word} 일정에 넣었어`)}
        className="pressable tap-target shrink-0 ml-auto max-w-[45%] truncate px-1 font-semibold text-[var(--color-cyan)]"
      >
        + {placeLabel(first)}
      </button>
    </div>
  );
}

export function TomorrowPreview({
  trip,
  todayIdx,
  onGoPlan,
}: {
  trip: TripDetail;
  todayIdx: number;
  onGoPlan?: () => void;
}) {
  const day = trip.days[todayIdx + 1];
  // PlanView 와 같은 queryKey → 요청 중복 없음
  const allWeather = useTripWeather(trip);
  const weather = allWeather[day?.date.slice(0, 10) ?? ""];
  const moveItem = useMoveItem(trip);
  const now = useNowMinute();
  // 저녁에 맡긴 택배는 내일 안에 못 갈 수 있음 — 오후 5시부터는 다르게 말함
  const late = !!now && tripHour(trip.timezone, now) >= 17;
  // "교통편 예약이 없어" 를 누르면 내일 날짜로 교통 예약 창
  const [moveOpen, setMoveOpen] = useState(false);
  if (!day) return null;
  const wet = isWet(weather);
  const change = tempChange(allWeather[trip.days[todayIdx].date.slice(0, 10)], weather);
  const date = day.date.slice(0, 10);
  const holiday = holidayOn(trip.timezone, date);
  // 내일 예약 (항공 출발·도착, 체크인·아웃) — 전날 저녁에 공항 갈 시각까지 미리
  const events = bookingEventsOn(trip.bookings, date);
  // 내일 숙소를 옮기면(체크아웃 + 다른 숙소 체크인) — 일본은 편의점·프런트에서 오늘 택배로 보내면 내일 다음 숙소에 도착
  const moving = isMovingDay(events);
  // 벚꽃 만개 무렵인데 내일 맑음 — 전날 밤에 '내일 꽃구경' 을 정하게
  const sakuraSunny =
    trip.timezone === "Asia/Tokyo" &&
    isSunny(weather) &&
    sakuraOn(date, regionOn(trip, date) ?? null)?.phase === "full";
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  // 체크인 예약으로 이미 위에 나온 숙소는 장소 줄에서 한 번 더 보이지 않게 ("지도에 올리기"로 만든 숙소)
  const move = moveInfo(trip, date);
  const moveLabel = move?.label ?? null;
  const rest = day.items.filter((it) => {
    const p = placeById.get(it.placeId);
    return !(p?.category === "stay" && events.some((e) => e.booking.title === p.name));
  });
  const shown = rest.slice(0, 3);
  return (
    <section aria-label="내일 일정" className="mt-6 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-3.5">
      <div className={cn("flow-root", day.items.length > 0 && "mb-2")}>
        {/* float — 제목이 두 줄이 되면 둘째 줄은 버튼 아래로 카드 폭을 다 씀 (320px 에서 3줄로 꺾였음) */}
        {onGoPlan && (
          <button
            type="button"
            onClick={onGoPlan}
            className="pressable tap-target tap-text float-right ml-2 whitespace-nowrap text-micro text-[var(--color-cyan)] px-1"
          >
            일정에서 보기
          </button>
        )}
        <h2 className="text-caption font-semibold text-[var(--color-text-3)]">
          {/* 체크인 숙소만 있는 날은 곳 수를 안 셈 — 아래 예약 줄에 이미 나옴 */}
          내일{rest.length > 0 ? ` · ${rest.length}곳` : day.items.length > 0 ? "" : " · 일정 없음"}
          {weather && (
            <span className="ml-1.5 whitespace-nowrap font-normal tabular-nums" aria-label={`${weather.label} 최고 ${weather.max}도 최저 ${weather.min}도`}>
              <WeatherIcon label={weather.label} /> {weather.max}°/{weather.min}°
            </span>
          )}
          {wet && (
            <span className="ml-1.5 whitespace-nowrap font-normal text-[var(--color-cyan)]">
              · 우산 챙겨
              {weather.rain && !(weather.rain.from <= 8 && weather.rain.to >= 21) && ` (${weather.rain.from}–${weather.rain.to + 1}시)`}
            </span>
          )}
          {change != null && (
            <span className={cn("ml-1.5 whitespace-nowrap font-normal", change < 0 && "text-[var(--color-cyan)]")}>
              · 오늘보다 {Math.abs(change)}° {change < 0 ? "추워" : "포근해"}
            </span>
          )}
          {/* 3월처럼 낮 15°·아침 4° 인 날 — 아침 기준으로 입고 나가면 낮엔 덥고, 반대면 밤에 추움 */}
          {weather && weather.max - weather.min >= 10 && <span className="ml-1.5 font-normal">· 일교차 커 — 겉옷</span>}
          {holiday && (
            <span className={cn("ml-1.5 font-normal", holiday.kind === "holiday" ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]")}>
              · {holiday.name}
            </span>
          )}
        </h2>
        {day.title && <p className="mt-0.5 text-body-s font-semibold break-words">{day.title}</p>}
      </div>
      {/* 내일 다른 도시(80km+)로 가는데 교통 예약이 없으면 — 신칸센 지정석은 미리 */}
      {moveLabel && !events.some((e) => e.booking.kind === "transport" || e.booking.kind === "flight") && (
        <div className={cn("mb-2 text-micro text-[var(--color-amber)]", day.items.length === 0 && "mt-1.5")}>
          내일 {moveLabel} — 교통편 예약이 없어{trip.timezone === "Asia/Tokyo" ? ` (${shinkansenTip(date)})` : ""}
          <div className="mt-1 flex gap-5">
            <button type="button" onClick={() => setMoveOpen(true)} className="pressable tap-target tap-text underline decoration-dotted underline-offset-2">
              예약 넣기
            </button>
            {move?.from && move.to && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${move.from.lat},${move.from.lng}&destination=${move.to.lat},${move.to.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="pressable tap-target tap-text underline decoration-dotted underline-offset-2"
              >
                경로 보기
              </a>
            )}
          </div>
          {moveOpen && (
            <BookingDialog
              tripId={trip.id}
              open
              onOpenChange={setMoveOpen}
              mode={{ kind: "create", preset: { kind: "transport", title: moveLabel, date, time: "10:00" } }}
            />
          )}
        </div>
      )}
      {/* 내일 첫 일정이 숙소에서 멀면(교토·나라 당일치기) — 전날 밤에 몇 시에 나설지 보게 경로 링크 */}
      {!moveLabel && (() => {
        const home = stayHomeOn(trip, trip.days[todayIdx].date.slice(0, 10));
        const firstItem = rest.find((it) => {
          const p = placeById.get(it.placeId);
          return p && p.category !== "stay" && p.lat != null && p.lng != null;
        });
        const first = firstItem && placeById.get(firstItem.placeId);
        const km = home && first ? haversineKm(home, first) : null;
        // 앞에 자리 모르는 일정·예약이 있으면 숙소에서 바로 가는 게 아닐 수 있음
        const booked = first && placeBooking(trip.bookings, date, [first.name, first.alias]);
        const direct = !!firstItem && rest[0] === firstItem && !events.some((e) => e.booking.id !== booked?.booking.id && firstItem.startTime && e.time < firstItem.startTime);
        const leave = direct ? departAt(dueTime(firstItem.startTime, booked?.time), km) : null;
        if (!home || !first || km == null || (km < 15 && !leave)) return null;
        return (
          <div className="mb-2 text-micro text-[var(--color-text-2)]">
            {leave ? (
              <>
                <b className="text-[var(--color-text)] tabular-nums">{leave}</b> 쯤 나서면 첫 일정에 맞아 — 숙소에서 {formatKm(km)}{" "}
              </>
            ) : (
              <>
                첫 일정 {placeLabel(first)} — 숙소에서 {formatKm(km)}{" "}
              </>
            )}
            <a
              href={`https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${home.lat},${home.lng}&destination=${first.lat},${first.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable tap-target tap-text whitespace-nowrap text-[var(--color-cyan)] underline decoration-dotted underline-offset-2"
            >
              경로 보기
            </a>
          </div>
        );
      })()}
      {/* 내일 현금만 받는 곳이 있고 지갑 현금을 기록 중이면 — 남은 현금을 보고 오늘 ATM 들를지 */}
      {(() => {
        const n = day.items.filter((it) => !it.visitedAt && cashOnly(placeById.get(it.placeId)?.notes ?? null)).length;
        if (!n || trip.walletCashIn == null) return null;
        const cur = defaultCurrency(trip.timezone);
        return (
          <div className="mb-2 text-micro text-[var(--color-amber)]">
            내일 현금만 받는 곳 {n}곳 — 지갑 남은 현금 {formatMoney(trip.walletCashIn - cashSpent(trip.expenses, cur), cur)}
          </div>
        );
      })()}
      {moving && (
        <div className={cn("mb-2 text-micro text-[var(--color-amber)]", day.items.length === 0 && "mt-1.5")}>
          내일 숙소 이동 — {trip.timezone === "Asia/Tokyo" ? (late ? "지금 택배(宅急便)를 맡기면 모레 도착할 수 있어. 보내려면 내일 쓸 건 빼 두기" : "큰 짐은 오늘 택배(宅急便)로 다음 숙소에 보내면 몸만 이동 (숙소에 미리 말해 두기)") : "체크아웃 뒤 짐은 숙소·역 보관함에"}
        </div>
      )}
      {day.items.length === 0 && <EmptyDaySuggest trip={trip} dayIdx={todayIdx + 1} word="내일" />}
      <FestivalLine trip={trip} iso={date} className={cn("mb-2", day.items.length === 0 && "mt-1.5")} />
      {sakuraSunny && (
        <div className={cn("mb-2 flex items-center gap-1.5 text-micro text-[var(--color-danger)]", day.items.length === 0 && "mt-1.5")}>
          <Flower2 aria-hidden className="w-3.5 h-3.5" />
          맑고 평년 벚꽃 만개 무렵 — 꽃구경하기 좋은 날
        </div>
      )}
      {/* 예약과 장소를 시각 순으로 한 줄로 — 예전엔 예약 먼저라 10:00 → 14:00 → 09:30 처럼 읽혔음.
          시각 없는 곳은 Plan 순서대로 앞 장소 바로 뒤 (CSS order 만 바꿈) */}
      <div className="flex flex-col gap-1">
      {events.length > 0 && (
        <ul className="contents" aria-label="내일 예약">
          {events.map(({ booking, label, time }) => {
            const flightOut = booking.kind === "flight" && label === "출발";
            const domestic = flightOut && isDomesticRoute(`${booking.title} ${booking.location ?? ""}`);
            const by = flightOut ? airportBy(time, domestic) : null;
            return (
              <li key={`${booking.id}-${label}`} style={{ order: mins(time) }} className="flex items-baseline gap-2 text-body-s min-w-0">
                <span className="w-11 shrink-0 whitespace-nowrap font-mono tabular-nums text-[var(--color-amber)]">{time}</span>
                {/* 라벨을 앞에 — 긴 숙소 이름 뒤에 두면 잘려서 체크인인지 체크아웃인지 안 보였음 */}
                <span className="shrink-0 whitespace-nowrap text-micro text-[var(--color-text-3)]">{label}</span>
                <span className="min-w-0 truncate">{booking.title}</span>
                {/* 새벽 출발이면 공항엔 오늘 밤에 — '내일' 카드라 그대로 쓰면 내일 밤으로 읽힘 */}
                {by && <span className="shrink-0 text-micro text-[var(--color-amber)]">공항 {by.prevDay ? "오늘 밤 " : ""}{by.time}까지</span>}
              </li>
            );
          })}
        </ul>
      )}
      <ol className="contents">
        {shown.map((it, i) => {
          const p = placeById.get(it.placeId);
          if (!p) return null;
          const at = shown.slice(0, i + 1).findLast((x) => x.startTime)?.startTime;
          return (
            <li key={it.id} style={{ order: at ? mins(at) : 0 }} className="flex items-baseline gap-2 text-body-s min-w-0">
              {/* 시각 있는 줄이 하나도 없으면 시각 칸 없이 — '·' 뒤로 빈칸만 넓게 남았음 */}
              {(events.length > 0 || shown.some((x) => x.startTime)) && (
                <span className="w-11 shrink-0 whitespace-nowrap font-mono tabular-nums text-[var(--color-text-3)]">
                  {it.startTime ?? "·"}
                </span>
              )}
              <span className="truncate">{placeLabel(p)}</span>
              {(() => {
                // 휴무면 문 여는 첫날로, 비 오는데 공원·정원 같은 야외면 예보상 맑은 첫날로 미루기 (한 달 살기는 날이 넉넉함)
                // 메모에 휴무 요일이 없는 일본 미술관·박물관은 월요일(공휴일이면 다음 날) 휴관으로 봄
                const shut = (iso: string) =>
                  shutOn(p, iso) || (trip.timezone === "Asia/Tokyo" && museumMaybeClosed(p, iso));
                const closed = shut(date);
                const rainOut = !closed && wet && isOutdoor(p);
                if (!closed && !rainOut) {
                  // 메모의 영업시간 밖에 잡힌 일정 — 전날 저녁에 시각 고치기
                  const h = outsideHours(p.notes, it.startTime, date);
                  if (h) return <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">{h} 밖</span>;
                  const left = closesBeforeEnd(p.notes, it.startTime, it.durationMin, date);
                  if (left != null) return <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">{left}분 뒤 닫음</span>;
                  // 영업시간에 내일 요일이 없음 ("화~일 11-21" 의 월요일)
                  if (noHoursThatDay(p.notes, date)) return <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">쉬는 날?</span>;
                  // 현금만 받는 곳 — 전날 ATM(세븐은행) 들를지 판단
                  if (cashOnly(p.notes)) return <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">현금만</span>;
                  return irregularClosed(p.notes) ? <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">휴무 확인</span> : null;
                }
                const to = trip.days.findIndex(
                  (d, i) =>
                    i > todayIdx + 1 &&
                    // 그날엔 이미 다른 도시에 있으면 미룰 날이 아님 (후쿠오카 공원을 오사카 가 있는 날로 미루던 것)
                    withinReach(trip, p, d.date.slice(0, 10)) &&
                    !shut(d.date.slice(0, 10)) &&
                    (!rainOut || isSunny(allWeather[d.date.slice(0, 10)])),
                );
                if (rainOut && to < 0) return null; // 예보에 맑은 날이 없으면 조용히
                return (
                  <>
                    <span
                      className={cn(
                        "shrink-0 text-micro font-semibold",
                        !closed ? "text-[var(--color-cyan)]" : shutOn(p, date) ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]",
                      )}
                    >
                      {closed ? (shutOn(p, date) ? "휴무" : "휴관일 듯") : "야외"}
                    </span>
                    {to > 0 && (
                      <button
                        type="button"
                        onClick={() => moveItem(it.id, todayIdx + 1, to, `${placeLabel(p)} — ${closed ? "휴무라" : "맑은 날로"} Day ${to + 1} 로 미뤘어`)}
                        className="pressable tap-target shrink-0 ml-auto text-micro text-[var(--color-cyan)] px-1"
                      >
                        Day {to + 1}{rainOut ? "(맑음)" : ""} 로 미루기
                      </button>
                    )}
                  </>
                );
              })()}
            </li>
          );
        })}
      </ol>
      </div>
      {rest.length > shown.length && (
        <div className="mt-1 text-micro text-[var(--color-text-4)]">
          외 {rest.length - shown.length}곳
        </div>
      )}
    </section>
  );
}

// 오늘 지출 한 줄 — 통화별 합계 + 경비 탭으로 (기록도 거기서). 여행 중 "얼마 썼지?" 를 바로.
export function TodaySpend({
  trip,
  todayIdx,
  onGoExpense,
  onRecordExpense,
}: {
  trip: TripDetail;
  todayIdx: number;
  onGoExpense?: () => void;
  onRecordExpense?: (memo: string, category: string, dayIdx?: number) => void;
}) {
  const date = trip.days[todayIdx]?.date.slice(0, 10);
  const rates = useKrwRates(trip.budgetCurrency ? [...trip.expenses.map((e) => e.currency), trip.budgetCurrency] : []);
  if (!date || !onGoExpense) return null;
  const today = trip.expenses.filter((e) => e.spentOn.slice(0, 10) === date);
  const totals = totalsByCurrency(today);
  // 예산을 정했으면 '오늘 쓸 수 있는 돈' = 어제까지 남은 예산 ÷ 남은 날 − 오늘 쓴 돈 (숙소비는 하루치에서 제외)
  let todayLeft: number | null = null;
  // 여행 예산을 어제까지 이미 다 썼으면 하루치가 없음 — "오늘 예산 7,013엔 넘음" 이 오늘 쓴 돈보다 커서 말이 안 됐음
  let overBudget: number | null = null;
  // 환율을 아직 못 받아 다른 통화 지출을 못 더했으면 하루치를 말하지 않음 (₩220만을 쓰고도 "남음" 이 떴음)
  if (trip.budgetAmount && trip.budgetCurrency && budgetStatus({ amount: 1, currency: trip.budgetCurrency }, trip.expenses, { start: date, end: date, today: date }, rates ?? {}).unconverted.length === 0) {
    const b = { amount: trip.budgetAmount, currency: trip.budgetCurrency, stay: trip.budgetPlan?.stay };
    const range = { start: trip.startDate.slice(0, 10), end: trip.endDate.slice(0, 10), today: date };
    const before = budgetStatus(b, trip.expenses.filter((e) => e.spentOn.slice(0, 10) < date), range, rates ?? {});
    const spentToday = budgetStatus(b, today.filter((e) => e.category !== "stay"), range, rates ?? {}).spent;
    if (before.remaining < 0) overBudget = budgetStatus(b, trip.expenses, range, rates ?? {}).spent - b.amount;
    else if (before.perDayLeft != null) todayLeft = before.perDayLeft - spentToday;
  }
  // 지갑 현금을 쓰고 있으면 같이 — "ATM 들러야 하나?" 를 Today 에서 바로
  const cur = defaultCurrency(trip.timezone);
  const wallet = trip.walletCashIn != null ? trip.walletCashIn - cashSpent(trip.expenses, cur) : null;
  // 마지막 이틀은 반대로 — 남은 엔화를 털고 가기 (한국 은행은 엔화 동전을 안 바꿔 줌)
  const leaving = todayIdx >= trip.days.length - 2;
  // 어제 기록이 하나도 없으면 — 긴 여행일수록 하루 빠뜨리면 그대로 잊힘. 그날 날짜로 바로 기록
  const yesterday = trip.days[todayIdx - 1]?.date.slice(0, 10);
  const missedYesterday =
    !!yesterday && !!onRecordExpense && trip.expenses.length > 0 && !trip.expenses.some((e) => e.spentOn.slice(0, 10) === yesterday);
  return (
    <div className="my-4">
      <button
        type="button"
        // '기록 >' — 경비 탭으로 가면서 금액 칸에 바로 커서 (한 번 더 누르지 않게)
        onClick={onRecordExpense ? () => onRecordExpense("", "food", todayIdx) : onGoExpense}
        className="pressable w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] text-left"
      >
        <Wallet aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
        <span className="flex-1 min-w-0 text-body-s">
          {totals.length ? (
            <>
              오늘 지출{" "}
              <b className="tabular-nums">{totals.map(([c, s]) => formatMoney(s, c)).join(" · ")}</b>
            </>
          ) : (
            <span className="text-[var(--color-text-3)]">오늘 쓴 돈 기록하기</span>
          )}
          {overBudget != null && trip.budgetCurrency && (
            <span className="block text-micro tabular-nums text-[var(--color-danger)]">
              여행 예산을 {formatMoney(Math.round(overBudget), trip.budgetCurrency)} 넘겼어
            </span>
          )}
          {todayLeft != null && trip.budgetCurrency && (
            <span className={cn("block text-micro tabular-nums", todayLeft < 0 ? "text-[var(--color-danger)]" : "text-[var(--color-text-3)]")}>
              {/* 마지막 날엔 남은 예산이 통째로 오늘 몫 — '오늘 예산 26만엔' 은 하루치로 읽혀 어색했음 */}
              {todayIdx === trip.days.length - 1 ? "" : "오늘 "}
              {todayLeft >= 0
                ? `예산 ${formatMoney(Math.round(todayLeft), trip.budgetCurrency)} 남음`
                : `예산 ${formatMoney(Math.round(-todayLeft), trip.budgetCurrency)} 넘음`}
            </span>
          )}
          {wallet != null && (
            <span className={cn("block text-micro tabular-nums", wallet < 0 ? "text-[var(--color-danger)]" : cur === "JPY" && wallet < 5000 ? "text-[var(--color-amber)]" : "text-[var(--color-text-3)]")}>
              {/* 음수 잔액은 "-¥151,402" 보다 무슨 뜻인지 — 인출 기록을 빠뜨렸거나 지갑을 맞춰야 함 */}
              {wallet < 0
                ? `지갑 현금: 넣은 것보다 ${formatMoney(Math.round(-wallet), cur)} 더 씀 — 경비 탭에서 맞추기`
                : `지갑 현금 ${formatMoney(Math.round(wallet), cur)}`}
              {/* 일본은 현금만 받는 가게가 아직 많음 — 바닥나기 전에. 편의점 ATM 은 해외 카드 대부분 됨 */}
              {cur === "JPY" && !leaving && wallet >= 0 && wallet < 5000 && " · 얼마 안 남았어, 편의점 ATM 들르기"}
              {cur === "JPY" && leaving && wallet > 0 && " · 귀국 전에 쓰고 가기 — 동전은 한국에서 못 바꿔 (편의점·IC카드 충전)"}
            </span>
          )}
        </span>
        <span className="shrink-0 inline-flex items-center text-micro text-[var(--color-cyan)]">
          기록
          <ChevronRight aria-hidden className="w-3.5 h-3.5" />
        </span>
      </button>
      {missedYesterday && (
        <button
          type="button"
          onClick={() => onRecordExpense!("", "food", todayIdx - 1)}
          className="pressable tap-target tap-text mt-1 px-1 text-micro text-[var(--color-text-3)]"
        >
          어제({formatDayMarker(trip.days[todayIdx - 1].date)}) 기록이 없어 — <span className="text-[var(--color-cyan)]">빠뜨린 거 적기</span>
        </button>
      )}
    </div>
  );
}

// 저녁인데 못 간 곳이 남았으면 "내일로 옮기기" — 여행 중 계획이 밀리는 건 흔함.
// 다녀왔어 표시가 없는 항목을 내일로 — 시각이 있으면 그 자리에, 없으면 맨 앞 (시간·메모는 유지), 되돌리기 제공.
export function CarryOver({ trip, todayIdx, now }: { trip: TripDetail; todayIdx: number; now: Date }) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const { show } = useToast();
  const updateItem = useUpdateDayItem(trip.id);
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  // 자정이 지나면 카드가 사라져 어제 못 간 곳이 그대로 묻혔음 — 낮 12시까지는 어제 것을 오늘로.
  // 어제 하나라도 다녀왔어를 누른 날만 (안 누르는 사람에게 아침마다 다 못 갔다고 하지 않게)
  const hour = tripHour(trip.timezone, now);
  const y = trip.days[todayIdx - 1];
  const morning = hour < 12 && !!y?.items.some((it) => it.visitedAt);
  const fromIdx = morning ? todayIdx - 1 : todayIdx;
  const [fromWord, toWord] = morning ? ["어제", "오늘"] : ["오늘", "내일"];
  const today = trip.days[fromIdx];
  const tomorrow = trip.days[fromIdx + 1];
  // 숙소는 "못 간 곳" 이 아니라 돌아가 자는 곳 → 제외. 아직 시각이 안 됐거나 지금 가 있을 일정(18:30 저녁)도 못 간 게 아님
  // 벌써 뒷날에 다시 넣은 곳은 뺌 — 두 번 들어가지 않게
  const again = new Set(trip.days.slice(fromIdx + 1).flatMap((d) => d.items.map((it) => it.placeId)));
  const left =
    today?.items.filter(
      (it, i) =>
        !it.visitedAt &&
        !again.has(it.placeId) &&
        placeById.get(it.placeId)?.category !== "stay" &&
        !(it.startTime && computeItemTimeState(it.startTime, stayMinutes(today.items, i), today.date, now, trip.timezone) !== "past"),
    ) ?? [];
  if (!today || !tomorrow || left.length === 0 || (!morning && hour < 17)) return null;
  // 저녁 8시 전에 시각 안 적은 곳 하나만 남았으면 바로 위 '다음 일정' 이 그곳 — 아직 갈 수 있음
  if (!morning && hour < 20 && left.length === 1 && !left[0].startTime && nextItem(trip, today, now)?.item === left[0]) return null;

  const shutThen = left.flatMap((it) => placeById.get(it.placeId) ?? []).filter((p) => shutOn(p, tomorrow.date.slice(0, 10)));
  // 옮기는 날 쉬는 곳은 빼고 옮김. 남은 게 다 쉬는 곳이면 알고도 옮길 수 있게
  const shutIds = new Set(shutThen.map((p) => p.id));
  const open = left.filter((it) => !shutIds.has(it.placeId));
  const movable = open.length > 0 ? open : left;

  function apply(next: TripDetail) {
    qc.setQueryData(tripKey(trip.id), next);
    layoutMut.mutate(toLayout(next));
  }
  function carry() {
    const prev = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
    const ids = new Set(movable.map((it) => it.id));
    const moving = prev.days[fromIdx].items.filter((it) => ids.has(it.id));
    apply({
      ...prev,
      days: prev.days.map((d, i) =>
        i === fromIdx
          ? { ...d, items: d.items.filter((it) => !ids.has(it.id)).map((it, j) => ({ ...it, order: j })) }
          : i === fromIdx + 1
            ? { ...d, items: mergeByTime(moving, d.items).map((it, j) => ({ ...it, order: j })) }
            : d,
      ),
    });
    haptic();
    show({
      variant: "success",
      title: `${moving.length}곳을 ${toWord}로 옮겼어`,
      action: {
        label: "되돌리기",
        onClick: () => {
          const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
          apply({ ...cur, days: restoreItems(cur.days, [prev.days[fromIdx], prev.days[fromIdx + 1]], ids) });
        },
      },
    });
  }

  function wentAll() {
    const at = new Date().toISOString();
    const ids = left.map((it) => it.id);
    ids.forEach((id) => updateItem.mutate({ id, visitedAt: at }));
    haptic();
    show({
      variant: "success",
      title: `${ids.length}곳 다녀온 걸로 했어`,
      action: { label: "되돌리기", onClick: () => ids.forEach((id) => updateItem.mutate({ id, visitedAt: null })) },
    });
  }

  return (
    <section
      aria-label={`못 간 곳 ${toWord}로`}
      className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5"
    >
      <div className="text-caption font-semibold text-[var(--color-text-2)]">{fromWord} 못 간 곳 {left.length}곳</div>
      <div className="mt-0.5 text-micro text-[var(--color-text-3)] truncate">
        {left
          .map((it) => placeById.get(it.placeId))
          .filter((p) => !!p)
          .map((p) => placeLabel(p!))
          .join(" · ")}
      </div>
      {shutThen.length > 0 && (
        <p className="mt-0.5 text-micro text-[var(--color-danger)]">
          {toWord}은 휴무{open.length > 0 && "라 빼고 옮겨"} — {shutThen.map((p) => placeLabel(p)).join(" · ")}
        </p>
      )}
      <div className="mt-2.5 flex gap-2">
        <button
          type="button"
          onClick={carry}
          className="pressable flex-[2] min-w-0 h-11 px-2 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-caption font-semibold"
        >
          {movable.length < left.length && `${movable.length}곳만 `}
          {open.length === 0 && "그래도 "}
          {toWord}
          {fromIdx + 1 === trip.days.length - 1 && "(떠나는 날)"}로 옮기기
        </button>
        <button type="button" onClick={wentAll} className="pressable flex-1 min-w-0 h-11 rounded-[var(--radius-md)] text-caption text-[var(--color-text-2)]">
          다녀왔어
        </button>
      </div>
    </section>
  );
}

// 숙소로 돌아가기 — 한곳에 오래 머무는 여행(한 달 살기)에선 하루 끝마다 쓰는 동선.
// 종류가 '숙소'인 장소(오늘 Day 에 든 것 우선), 없으면 지금 묵는 숙소 예약의 주소.
// 숙소 예약이 오늘을 걸치면 체크아웃 날짜·남은 박 수도.
export function HomeBase({
  trip,
  todayIdx,
  now,
  userLocation,
}: {
  trip: TripDetail;
  todayIdx: number;
  now?: Date | null;
  userLocation?: { lat: number; lng: number } | null;
}) {
  const today = trip.days[todayIdx]?.date.slice(0, 10);
  // 새벽 4시까지는 전날 밤으로 — 숙소를 옮기는 날 0시 반에 아직 체크인도 안 한 새 숙소로 안내하던 것
  const yesterday = trip.days[todayIdx - 1]?.date.slice(0, 10);
  // 묵는 중인 숙소 예약 — 체크아웃 당일도 포함하되, 같은 날 체크인하는 다음 숙소가 있으면 그쪽 우선
  const stayRange = (b: TripDetail["bookings"][number]) => ({
    s: bookingIsoToInput(b.startAt, b.localTime).slice(0, 10),
    e: bookingIsoToInput(b.endAt!, b.localTime).slice(0, 10),
  });
  const stayBookings = today ? trip.bookings.filter((b) => b.kind === "stay" && b.endAt) : [];
  const stayOn = (iso: string) => stayBookings.find((b) => stayRange(b).s <= iso && iso < stayRange(b).e);
  const lateNight = !!now && tripHour(trip.timezone, now) < 4 && !!yesterday && !!stayOn(yesterday);
  const asOf = lateNight ? yesterday! : today;
  const stayBooking =
    (asOf ? stayOn(asOf) : undefined) ??
    stayBookings.find((b) => stayRange(b).e === today);
  const stays = trip.places.filter((p) => p.category === "stay" && canNavigate(p));
  const todayIds = new Set((trip.days[todayIdx]?.items ?? []).map((it) => it.placeId));
  // 오늘 밤을 덮는 예약의 숙소 → 오늘 Day 에 든 숙소 → 오늘 있는 지역(80km) 안의 숙소 → (숙소 예약 주소가 있으면 그것) → 아무 숙소.
  // 도쿄 2주 + 교토 2주면 교토 구간에 도쿄 집으로 '돌아가기' 가 뜨던 것.
  const home = asOf ? stayHomeOn(trip, asOf) : undefined;
  // 다른 기간에 잡아 둔 숙소는 빼고 — 같은 도시에서 옮기면 가까운 쪽(지난·다음 숙소)이 뜨거나 카드가 통째로 사라졌음.
  // (같은 숙소를 두 번 잡은 여행 — 지금 묵는 예약이 그중 하나면 그대로)
  const isAt = (b: { title: string }, p: { name: string }) => b.title.length >= 2 && (p.name.includes(b.title) || b.title.includes(p.name));
  const open = stays.filter((p) => (stayBooking && isAt(stayBooking, p)) || !stayBookings.some((b) => isAt(b, p)));
  const nearStay = today ? nearestWithin(regionOn(trip, today), open, 80) : undefined;
  const stayPlace = home ?? stays.find((p) => todayIds.has(p.id)) ?? nearStay ?? (stayBooking?.location ? undefined : open[0]);
  const stay =
    stayPlace ??
    (stayBooking?.location
      ? { name: stayBooking.title, alias: null, address: stayBooking.location, lat: null, lng: null, googlePlaceId: null }
      : null);
  if (!stay) return null;
  let checkout: { date: string; nights: number; time: string } | null = null;
  // 옮기는 날(새 숙소는 예약 없이 장소만) — 새 숙소 카드에 떠나는 숙소의 체크아웃·열쇠 안내를 붙이지 않게
  const leaving = !!stayBooking && stayRange(stayBooking).e === today && !!stayPlace && stays.length > 1 && !isAt(stayBooking, stayPlace);
  if (stayBooking?.endAt && today && !leaving) {
    const endAt = bookingIsoToInput(stayBooking.endAt, stayBooking.localTime);
    const end = endAt.slice(0, 10);
    const nights = Math.round((Date.parse(end + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
    // 00:00 은 시각 없이 날짜만 넣은 예약 → 표시 안 함
    checkout = { date: formatDayMarker(end + "T00:00:00Z"), nights, time: endAt.slice(11, 16) === "00:00" ? "" : endAt.slice(11, 16) };
  }
  const checkoutNote = noteValue(trip.notes, CHECKOUT_KEY);
  // 체크인 날: 메모의 '현관·도어락: 1234#' — 처음 도착해서 가장 먼저 찾는 것
  const checkinToday = !!stayBooking && stayRange(stayBooking).s === today;
  const doorNote = noteValue(trip.notes, DOOR_KEY);
  const wifiNote = noteValue(trip.notes, WIFI_KEY);
  // 밤에 숙소에서 멀리 나와 있으면 막차 — 일본 전철은 보통 0시 전후로 끊기고 심야 택시는 할증
  const awayKm = userLocation ? haversineKm(userLocation, stay) : null;
  const h = now ? tripHour(trip.timezone, now) : 12;
  const away = awayKm != null && awayKm > 2;
  // 메모에 막차 시각이 있으면 그걸로 — 위치를 몰라도 (숙소 근처인 걸 알 때만 숨김)
  const wall = now ? wallClockNow(trip.timezone, now) : null;
  const train = wall && (away || awayKm == null) ? lastTrain(trip.notes, wall, trip.timezone) : null;
  const trainHint = !train && away ? (h >= 22 ? "late" : h < 4 ? "gone" : null) : null;
  const pill =
    "pressable shrink-0 inline-flex items-center justify-center h-11 px-3 rounded-[var(--radius-md)] text-caption font-semibold";
  return (
    <section
      aria-label="숙소로 돌아가기"
      className="my-4 first:mt-0 flex flex-wrap items-center gap-2 px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-line)]"
    >
      <House aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-violet)]" />
      <span className="flex-1 min-w-[9rem]">
        <span className="block truncate text-body-s">{placeLabel(stay)}</span>
        {checkout && (
          <span className="block truncate text-micro text-[var(--color-text-3)] tabular-nums">
            {checkout.nights <= 0
              ? checkout.time && wall && wall.slice(11) > checkout.time && wall.slice(0, 10) === today
                ? `체크아웃 ${checkout.time} 지남 — 짐 맡겼으면 여기로`
                : `오늘 체크아웃${checkout.time ? ` ${checkout.time}` : ""}`
              : <>체크아웃 {checkout.date}{checkout.time && ` ${checkout.time}`} · {checkout.nights === 1 ? "오늘 밤이 마지막" : `${checkout.nights}박 남음`}</>}
          </span>
        )}
        {/* 체크아웃 전날·당일: 메모의 '체크아웃 방법: 열쇠는 우편함, 쓰레기 정리' 같은 집주인 안내를 바로 */}
        {checkout && checkout.nights <= 1 && checkoutNote && (
          <span className="block text-micro text-[var(--color-amber)]">{checkoutNote}</span>
        )}
        {checkinToday && doorNote && (
          <span className="block text-micro text-[var(--color-amber)]">현관 {doorNote}</span>
        )}
        {checkinToday && wifiNote && (
          <span className="block text-micro text-[var(--color-text-3)]">와이파이 {wifiNote}</span>
        )}
        {train && (
          <span
            role="status"
            className={cn("block text-micro font-semibold tabular-nums", train.left <= 60 ? "text-[var(--color-amber)]" : "text-[var(--color-text-2)]")}
          >
            {train.left >= 0
              ? `막차 ${train.time} — ${train.left >= 60 ? `${Math.floor(train.left / 60)}시간${train.left % 60 ? ` ${train.left % 60}분` : ""}` : `${train.left}분`} 남음`
              : `막차(${train.time})가 끊겼어 — 택시${stay.address ? "면 '주소' 를 기사님께" : "로"}`}
          </span>
        )}
        {trainHint && (
          <span role="status" className="block text-micro font-semibold text-[var(--color-amber)]">
            {trainHint === "late"
              ? `숙소까지 ${formatKm(awayKm!)} — 막차 시간 확인 (보통 0시 전후)`
              : `막차가 끊겼으면 택시${stay.address ? " — '주소' 를 기사님께" : ""}`}
          </span>
        )}
      </span>
      <span className="ml-auto flex gap-2">
      {canNavigate(stay) && (
        <a
          href={googleDirectionsUrl(stay, "transit")}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`돌아가기 — ${placeLabel(stay)}까지 대중교통 길찾기`}
          className={`${pill} bg-[var(--color-cyan)] text-[var(--color-app)]`}
        >
          <TrainFront aria-hidden className="w-4 h-4 mr-1" />
          돌아가기
        </a>
      )}
      {stay.address && (
        <ShowAddressButton
          name={stay.name}
          address={stay.address}
          label={
            <>
              <CarTaxiFront aria-hidden className="w-4 h-4 mr-1" />
              주소
            </>
          }
          className={`${pill} bg-[var(--color-elevated)] border border-[var(--color-line)]`}
        />
      )}
      </span>
    </section>
  );
}

// 쓰레기 내놓는 날 — 여행 메모의 "쓰레기 — 종류: 요일" 줄에서. 일본은 수거일 아침(보통 8시)까지
// 내놓아야 하니 오전엔 오늘 것, 저녁(17시~)엔 내일 아침 것을 미리 알려 줌. 그 외 시간엔 숨김.
export function GarbageDay({ trip, todayIdx, now }: { trip: TripDetail; todayIdx: number; now: Date }) {
  const [open, setOpen] = useState(false);
  const h = tripHour(trip.timezone, now);
  const tomorrow = h >= 17;
  if (!tomorrow && h >= 10) return null; // 8시 마감이 한참 지나면 자리만 차지
  const day = trip.days[todayIdx + (tomorrow ? 1 : 0)];
  if (!day) return null;
  const rules = parseGarbage(trip.notes);
  // 지금 묵는 숙소 예약 — 호텔(일주일 미만)에선 쓰레기를 내놓을 일이 없으니 숨기고,
  // 안내는 긴 숙소(에어비앤비)에 들어간 첫 사흘에. 숙소 예약이 없는 여행은 예전처럼 여행 첫 사흘.
  const iso = day.date.slice(0, 10);
  const city = garbageCity(trip, trip.days[todayIdx].date.slice(0, 10));
  const dayN = (v: string) => Date.parse(`${v.slice(0, 10)}T00:00:00Z`) / 86_400_000;
  const stays = trip.bookings
    .filter((b) => b.kind === "stay" && b.endAt)
    .map((b) => ({ s: bookingIsoToInput(b.startAt, b.localTime), e: bookingIsoToInput(b.endAt!, b.localTime) }));
  // 아침에 내놓는 거라 그 전날 밤 잔 곳 기준 — 에어비앤비에서 나가는 날 아침이 마지막 수거 (다음 호텔 기준이면 안 떴음)
  const stay =
    stays.find((b) => b.s.slice(0, 10) < iso && iso <= b.e.slice(0, 10)) ?? stays.find((b) => b.s.slice(0, 10) === iso);
  if (stay && dayN(stay.e) - dayN(stay.s) < 7) return null;
  // 한 달 살기 첫 사흘(동네 익히는 때)만 — 규칙을 적어 두면 알려 준다는 걸 한 번 알려 줌
  if (rules.length === 0) {
    const sinceIn = stay ? dayN(iso) - dayN(stay.s) : todayIdx;
    if (trip.timezone !== "Asia/Tokyo" || trip.days.length < 14 || sinceIn > 2) return null;
    return (
      <p className="mb-4 flex items-start gap-2 text-micro text-[var(--color-text-3)]">
        <Trash2 aria-hidden className="w-3.5 h-3.5 mt-px shrink-0" />
        <span>
          쓰레기 내놓는 요일을 여행 메모에 <b className="text-[var(--color-text-2)]">쓰레기 — {isOsaka(city) ? "보통" : "타는"} 쓰레기: 월·목</b> 처럼 적어 두면
          전날 저녁·당일 아침에 알려 줄게
        </span>
      </p>
    );
  }
  const kinds = garbageOn(rules, iso);
  if (kinds.length === 0) return null;
  // 떠나기 전 마지막 수거 — 놓치면 쓰레기를 안고 나가야 함
  // 연말연시라 안 걷을 수 있는 날엔 '마지막 수거'라고 하지 않음 (그 앞 수거 때 이미 알려 줬음)
  const last = trip.timezone === "Asia/Tokyo" && noPickup(iso, city) ? [] : lastPickups(rules, iso, (stay?.e ?? trip.endDate).slice(0, 10), city);
  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)]"
    >
      <Trash2 aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-ok)]" />
      <span className="flex-1 min-w-0 text-body-s">
        {tomorrow ? "내일 아침" : "오늘 아침"} <b>{kinds.join(" · ")}</b>
        {trip.timezone === "Asia/Tokyo" && noPickup(iso, city) ? (
          <span className="block text-micro text-[var(--color-amber)]">{isOsaka(city) ? "오사카시는 1/3까지 안 걷어" : "연말연시엔 안 걷는 동네가 많아 — 안내문 확인"}</span>
        ) : (
          <span className="block text-micro text-[var(--color-text-3)]">8시까지 정해진 봉투·장소에 내놓기</span>
        )}
        {last.length > 0 && (
          <span className="block text-micro font-semibold text-[var(--color-amber)]">
            떠나기 전 마지막{last.length < kinds.length && ` ${last.join(" · ")}`} 수거야
          </span>
        )}
      </span>
      {trip.timezone === "Asia/Tokyo" && (
        <>
          <button type="button" onClick={() => setOpen(true)} className="pressable tap-target tap-text shrink-0 px-1 text-caption text-[var(--color-cyan)]">
            분류 찾기
          </button>
          <GarbageSheet open={open} onOpenChange={setOpen} notes={trip.notes} timezone={trip.timezone} city={city} />
        </>
      )}
    </div>
  );
}

// 출국 전날·당일 — 면세 후보 쇼핑(엔화 5,000↑)이 있으면 공항 환급 잊지 않게. 2026.11 부터 일본 면세는
// 매장에서 세금까지 내고 출국 때 세관에서 돌려받는 방식 → 짐을 부치기 전에 확인 (부친 뒤엔 안 됨).
export function TaxRefundReminder({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  if (todayIdx < trip.days.length - 2) return null;
  // 산 지 90일 안에 나가야 함 (석 달 넘게 있는 여행)
  const last = Date.parse(trip.endDate.slice(0, 10));
  const items = trip.expenses.filter((e) => isTaxFreeCandidate(e) && last - Date.parse(e.spentOn.slice(0, 10)) <= 90 * 86_400_000);
  if (items.length === 0) return null;
  const names = [...new Set(items.map((e) => e.memo?.trim()).filter(Boolean))];
  const sum = items.reduce((a, e) => a + e.amount, 0);
  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-amber)_45%,var(--color-line))] bg-[var(--color-surface)]"
    >
      <Receipt aria-hidden className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-amber)]" />
      <span className="flex-1 min-w-0 text-body-s">
        면세 환급 받을 쇼핑 <b className="tabular-nums">{items.length}건 · {formatMoney(sum, "JPY")}</b>
        <span className="block text-micro text-[var(--color-text-3)]">
          {names.length > 0 && <span className="block truncate">{names.join(" · ")}</span>}
          공항에서 짐 부치기 전에 면세 단말기부터 — 여권·영수증·물건을 바로 꺼낼 수 있게. 하나라도 먹거나 쓴 영수증은 환급이 안 돼
        </span>
      </span>
    </div>
  );
}

// 주간 회고 — 2주+ 여행에서 WEEK 블록 마지막 날 저녁(17시~). 한 달이 흐려지지 않게 주마다 한 장.
export function WeekRecap({ trip, todayIdx, now }: { trip: TripDetail; todayIdx: number; now: Date }) {
  const r = tripHour(trip.timezone, now) >= 17 ? weekRecap(trip, todayIdx) : null;
  if (!r) return null;
  const bestPlace = r.best ? trip.places.find((p) => p.id === r.best!.placeId) : null;
  const left = trip.days.length - todayIdx - 1;
  return (
    <section
      aria-label={`WEEK ${r.week} 회고`}
      className="mb-4 rounded-[var(--radius-lg)] border border-[color-mix(in_oklab,var(--color-violet)_45%,var(--color-line))] bg-[color-mix(in_oklab,var(--color-violet)_8%,var(--color-surface))] p-3.5"
    >
      <div className="text-title font-bold">WEEK {r.week} 끝!</div>
      <div className="mt-1 text-caption text-[var(--color-text-2)] tabular-nums">
        {r.visited}곳 다녀옴
        {r.totals.length > 0 && <> · {r.totals.map(([c, v]) => formatMoney(v, c)).join(" · ")} 씀</>}
      </div>
      {bestPlace && r.best!.rating >= 4 && (
        <div className="mt-1 text-caption text-[var(--color-text-3)] truncate">
          이번 주 최고: {placeLabel(bestPlace)}{" "}
          <Star aria-hidden className="inline w-3 h-3 fill-current align-[-0.1em] text-[var(--color-amber)]" />
          {r.best!.rating}
        </div>
      )}
      {left > 0 && <div className="mt-1 text-micro text-[var(--color-text-3)]">남은 {left}일</div>}
    </section>
  );
}

// 매주 할 일 — 여행 메모의 "매주 — 빨래: 수·일" 에서 오늘 요일 것. 한 달 살기의 생활 리듬(빨래·장보기·충전).
export function TodayRoutines({ trip, todayIdx, onGoChecklist }: { trip: TripDetail; todayIdx: number; onGoChecklist?: () => void }) {
  const day = trip.days[todayIdx];
  const allWeather = useTripWeather(trip);
  const weather = allWeather[day?.date.slice(0, 10) ?? ""];
  if (!day) return null;
  const todo = garbageOn(parseRoutines(trip.notes), day.date.slice(0, 10));
  if (todo.length === 0) return null;
  // 빨래하는 날인데 비 — 밖에 널지 말고 코인 건조기·실내 건조
  const laundry = todo.some((t) => /빨래|세탁|洗濯/.test(t));
  const wetLaundry = laundry && isWet(weather);
  const dry = wetLaundry ? dryDay(allWeather, trip.days.slice(todayIdx + 1).map((d) => d.date.slice(0, 10))) : null;
  // 일본 2–4월은 삼나무·노송나무 꽃가루 철 — 밖에 널면 빨래에 붙어 들어옴 (현지인도 실내 건조)
  const month = Number(day.date.slice(5, 7));
  const pollenLaundry = laundry && !wetLaundry && trip.timezone === "Asia/Tokyo" && month >= 2 && month <= 4;
  // 장보기 날이면 체크리스트 '살 것' 으로 바로
  const buy = todo.some((t) => /장보기|마트|買い物/.test(t))
    ? trip.checklists.filter((c) => c.category === "buy" && !c.done).length
    : 0;
  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)]"
    >
      <Repeat aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-violet)]" />
      <span className="flex-1 min-w-0 text-body-s">
        오늘 할 일 <b>{todo.join(" · ")}</b>
        {wetLaundry && (
          <span className="block text-micro text-[var(--color-amber)]">
            {dry
              ? `비 소식 — ${formatDayMarker(`${dry}T00:00:00Z`)}(${allWeather[dry].label})이 말리기 좋아`
              : "비 소식 — 빨래는 실내 건조·코인 건조기로"}
          </span>
        )}
        {pollenLaundry && (
          <span className="block text-micro text-[var(--color-text-3)]">꽃가루 철 — 밖에 널면 붙어 들어와, 실내 건조 추천</span>
        )}
        {/* 일본 슈퍼는 저녁부터 도시락·반찬에 할인 스티커 — 한 달 식비를 가장 크게 줄이는 때 */}
        {trip.timezone === "Asia/Tokyo" && todo.some((t) => /장보기|슈퍼|마트/.test(t)) && (
          <span className="block text-micro text-[var(--color-text-3)]">저녁 7시 전후부터 도시락·반찬에 할인(割引·半額) 스티커</span>
        )}
      </span>
      {buy > 0 && onGoChecklist && (
        <button type="button" onClick={onGoChecklist} className="pressable tap-target tap-text shrink-0 inline-flex items-center text-micro text-[var(--color-cyan)]">
          살 것 {buy}
          <ChevronRight aria-hidden className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

// 근처에 저장해 둔 곳 (나중 날에 넣어 둔 곳 포함) — 한 달 살기는 '언젠가 가 볼 곳' 을 날짜 없이 잔뜩 모아 두고 동네를 걷다 들름.
// 날짜 미정 장소 중 지금 위치에서 1.5km 안, 가까운 순 3곳. 탭하면 오늘 일정 끝에 넣음 (되돌리기 가능).
const NEARBY_KM = 1.5;
export function NearbySaved({
  trip,
  todayIdx,
  now,
  userLocation,
}: {
  trip: TripDetail;
  todayIdx: number;
  now: Date;
  userLocation: { lat: number; lng: number } | null;
}) {
  const addToDay = useAddToDay(trip);
  const moveItem = useMoveItem(trip);
  const allWeather = useTripWeather(trip);
  const day = trip.days[todayIdx];
  if (!day) return null;
  const date = day.date.slice(0, 10);
  const wet = isWet(allWeather[date]);
  const wall = wallClockNow(trip.timezone, now)?.slice(11, 16);
  // 위치를 못 쓰면(권한 꺼짐) 오늘 있는 지역의 숙소 기준 — 아침에 '오늘 동네에서 뭐 하지'
  const stay = nearestWithin(regionOn(trip, date), trip.places.filter((p) => p.category === "stay"), 80);
  const origin = userLocation ?? (stay ? { lat: stay.lat!, lng: stay.lng! } : null);
  if (!origin) return null;
  const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
  // 나중 날에 넣어 둔 곳도 — 마침 근처면 오늘로 당기기 (가장 이른 날 것, 안 다녀온 것만)
  const later = new Map<number, { itemId: number; dayIdx: number }>();
  for (let i = trip.days.length - 1; i > todayIdx; i--) {
    for (const it of trip.days[i].items) if (!it.visitedAt) later.set(it.placeId, { itemId: it.id, dayIdx: i });
  }
  const near = trip.places
    .filter((p) => (!assigned.has(p.id) || later.has(p.id)) && p.category !== "stay")
    .filter((p) => !day.items.some((it) => it.placeId === p.id))
    .map((p) => ({ p, km: haversineKm(origin, p), later: later.get(p.id) }))
    .filter((x): x is { p: (typeof trip.places)[number]; km: number; later: { itemId: number; dayIdx: number } | undefined } => x.km != null && x.km <= NEARBY_KM)
    // 비 오는 날은 실내(미술관 등) 먼저, 그다음 가까운 순
    .sort((a, b) => (wet ? Number(isIndoor(b.p)) - Number(isIndoor(a.p)) : 0) || a.km - b.km)
    .slice(0, 3);
  if (near.length === 0) return null;

  const moveToday = (itemId: number, fromIdx: number, name: string) =>
    moveItem(itemId, fromIdx, todayIdx, `${name} — Day ${fromIdx + 1} 에서 오늘로 옮겼어`);

  const addToday = (placeId: number, name: string) => addToDay(placeId, todayIdx, `${name} — 오늘 일정에 넣었어`);

  return (
    <section aria-label="근처에 저장해 둔 곳" className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
      <div className="text-caption font-semibold text-[var(--color-text-2)]">{userLocation ? "근처에" : "숙소 근처에"} 저장해 둔 곳</div>
      <ul className="mt-1.5 flex flex-col">
        {near.map(({ p, km, later: at }) => {
          const walk = walkMinutes(km);
          const label = placeLabel(p);
          return (
            <li key={p.id} className="flex items-center gap-2 py-1.5 border-t border-[var(--color-line)] first:border-t-0">
              <div className="flex-1 min-w-0">
                <div className="text-body-s font-semibold truncate">{label}</div>
                <div className="text-micro text-[var(--color-text-3)] font-mono tabular-nums">
                  {formatKm(km)}
                  {walk != null && <> · 도보 {walk}분</>}
                  {at && <span className="ml-1.5 font-sans">Day {at.dayIdx + 1} 에 넣어 둠</span>}
                  {shutOn(p, date) ? (
                    <span className="ml-1.5 font-sans font-semibold text-[var(--color-danger)]">오늘 휴무</span>
                  ) : (
                    trip.timezone === "Asia/Tokyo" &&
                    museumMaybeClosed(p, date) && (
                      <span className="ml-1.5 font-sans font-semibold text-[var(--color-amber)]">휴관일 듯</span>
                    )
                  )}
                  {/* 메모의 영업시간 밖 — 지금 가도 닫혀 있음 */}
                  {wall && outsideHours(p.notes, wall, date) && (
                    <span className="ml-1.5 font-sans font-semibold text-[var(--color-amber)]">지금 닫힘</span>
                  )}
                  {/* 걸어가는 동안 닫힐 수도 — 1시간 안에 닫는 곳 */}
                  {wall && (minutesToClose(p.notes, wall, date) ?? 99) <= 60 && (
                    <span className="ml-1.5 font-sans font-semibold text-[var(--color-amber)]">{minutesToClose(p.notes, wall, date)}분 뒤 닫음</span>
                  )}
                  {cashOnly(p.notes) && <span className="ml-1.5 font-sans font-semibold text-[var(--color-amber)]">현금만</span>}
                  {/* 비 오는 날 — 실내는 가기 좋고, 공원·정원은 다른 날로 */}
                  {wet && (isIndoor(p) || isOutdoor(p)) && (
                    <span className="ml-1.5 font-sans text-[var(--color-cyan)]">{isIndoor(p) ? "실내" : "비 · 야외"}</span>
                  )}
                </div>
              </div>
              {canNavigate(p) && (
                <a
                  href={googleDirectionsUrl(p, walk != null ? "walking" : "transit")}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${label} 길찾기`}
                  className="pressable tap-target shrink-0 px-2 text-caption font-semibold text-[var(--color-cyan)]"
                >
                  길찾기
                </a>
              )}
              <button
                type="button"
                onClick={() => (at ? moveToday(at.itemId, at.dayIdx, label) : addToday(p.id, label))}
                aria-label={at ? `${label} Day ${at.dayIdx + 1} 에서 오늘로 옮기기` : `${label} 오늘 일정에 넣기`}
                className="pressable tap-target shrink-0 px-2 text-caption font-semibold text-[var(--color-text-2)]"
              >
                {at ? "오늘로" : "+ 오늘"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// 새 주 아침 — 2주+ 여행에서 WEEK 블록 첫날 오전. 이번 주 빈 날이 많고 날짜 미정 장소가 있으면 나눠 넣자고.
export function WeekPlan({ trip, todayIdx, now, onGoPlan }: { trip: TripDetail; todayIdx: number; now: Date; onGoPlan?: () => void }) {
  const weather = useTripWeather(trip);
  // 마지막 열흘은 '아직 못 가 본 곳' 카드가 대신
  if (!onGoPlan || trip.days.length < 14 || nearEnd(trip.days.length, todayIdx) || todayIdx === 0 || todayIdx % 7 !== 0 || tripHour(trip.timezone, now) >= 12) return null;
  const week = trip.days.slice(todayIdx, todayIdx + 7);
  const empty = week.filter((d) => d.items.length === 0 && !keepFree(d.title)).length;
  const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
  const saved = trip.places.filter((p) => !assigned.has(p.id) && p.category !== "stay").length;
  if (empty < 3 || saved === 0) return null;
  // 이번 주 맑은 날 — 꽃구경·야외는 이날로 (예보 있는 날만)
  const sunny = week
    .filter((d) => isSunny(weather[d.date.slice(0, 10)]))
    .map((d) => formatDayMarker(d.date));
  const special = holidaysIn(trip.timezone, week.map((d) => d.date.slice(0, 10)));
  return (
    <button
      type="button"
      onClick={onGoPlan}
      className="pressable mb-4 w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] text-left"
    >
      <span className="flex-1 min-w-0 text-body-s">
        WEEK {todayIdx / 7 + 1} 시작 — 빈 날 <b className="tabular-nums">{empty}일</b>
        <span className="block text-micro text-[var(--color-text-3)]">날짜 미정으로 모아 둔 {saved}곳을 나눠 넣어 볼까</span>
        {sunny.length > 0 && <span className="block text-micro text-[var(--color-text-3)] tabular-nums">맑음 예보 {sunny.join(" · ")} — 야외는 이날로</span>}
        {/* 이번 주 공휴일·연휴 다음 날(미술관 휴관) — 쉬는 가게·붐비는 날 피해서 */}
        {special.length > 0 && (
          <span className="block text-micro text-[var(--color-amber)] truncate tabular-nums">
            {special.map((h) => `${formatDayMarker(h.from)} ${h.name.replace(/^공휴일 · /, "")}`).join(" · ")}
          </span>
        )}
      </span>
      <span className="shrink-0 inline-flex items-center text-micro text-[var(--color-cyan)]">
        Plan
        <ChevronRight aria-hidden className="w-3.5 h-3.5" />
      </span>
    </button>
  );
}

// 체크 카드 (떠나기 전 할 일 · 도착 후 할 일) — 체크 상태는 이 기기에 (여행·카드별).
function TodoCard({ label, sub, storageKey, items, onOwn, foot }: { label: string; sub: string; storageKey: string; items: (WrapUpItem & { own?: number })[]; onOwn?: (id: number, text: string) => void; foot?: React.ReactNode }) {
  const [raw, setRaw] = useLocalStorageString(storageKey);
  const done = new Set((raw ?? "").split(",").filter(Boolean));
  const left = items.filter((it) => !done.has(it.id)).length;
  // 접힘: 안 한 것 3개만 (Today 가 길어져 오늘 일정이 화면 아래로 밀리지 않게). 펼치면 한 것까지 전부.
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.filter((it) => !done.has(it.id)).slice(0, items.some((it) => it.own != null) ? 5 : 3);
  const hiddenCount = items.length - shown.length;
  // 직접 적은 걸 체크하면 겹쳐서 숨긴 기본 항목도 한 것으로 — 그 자리에 다시 나타나지 않게
  const tickOwn = (id: number, text: string) => {
    const same = sameAs(text);
    if (same.length > 0) setRaw([...new Set([...done, ...same])].join(","));
    onOwn?.(id, text);
  };
  const toggle = (id: string) => {
    haptic();
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setRaw([...next].join(","));
  };
  return (
    <section aria-label={label} className="mb-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-body-s font-semibold">
          {label} <span className="text-micro font-normal text-[var(--color-text-3)]">· {sub}</span>
        </h3>
        <span className="text-micro text-[var(--color-text-3)] tabular-nums">{left === 0 ? "다 했어" : `${left}개 남음`}</span>
      </div>
      <ul className="mt-2 space-y-0.5">
        {shown.map((it) => {
          const checked = done.has(it.id);
          return (
            <li key={it.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => (it.own != null ? tickOwn(it.own, it.text) : toggle(it.id))}
                className="pressable w-full min-h-11 flex items-start gap-2.5 py-1.5 text-left"
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 w-5 h-5 shrink-0 rounded-[6px] border flex items-center justify-center",
                    checked ? "bg-[var(--color-cyan)] border-[var(--color-cyan)] text-[var(--color-app)]" : "border-[var(--color-line-2)]",
                  )}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className={cn("block text-body-s", checked && "line-through text-[var(--color-text-3)]")}>{it.text}</span>
                  {it.hint && !checked && <span className="block text-micro text-[var(--color-text-3)]">{it.hint}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {(hiddenCount > 0 || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="pressable tap-target mt-1 text-micro text-[var(--color-cyan)]"
        >
          {expanded ? "접기" : `${hiddenCount}개 더 보기${left < items.length ? " (한 것 포함)" : ""}`}
        </button>
      )}
      {foot}
    </section>
  );
}

// 떠나기 전 할 일 — 1주 넘는 여행의 마지막 사흘.
export function WrapUp({ trip, todayIdx, onGoChecklist }: { trip: TripDetail; todayIdx: number; onGoChecklist?: () => void }) {
  const show = trip.days.length >= 7 && todayIdx >= 0 && todayIdx >= trip.days.length - 3;
  const bought = show && !trip.timezone.startsWith("Asia/Seoul") ? totalsByCurrency(trip.expenses.filter((e) => e.category === "shopping")) : [];
  const update = useUpdateChecklist(trip.id);
  const { show: toast } = useToast();
  const rates = useKrwRates(bought.length > 0 ? [...bought.map(([c]) => c), "USD"] : []);
  if (!show) return null;
  const dLeft = trip.days.length - 1 - todayIdx;
  const duty = rates && dutyItem(totalInKrw(bought, rates), rates.USD);
  const items = wrapUpItems(trip.timezone, dLeft);
  // 가기 전에 사기로 한 것 — 이름을 봐야 어디서 살지 떠오름
  const buy = trip.checklists.filter((c) => c.category === "buy" && !c.done);
  // 아직 더 살 수 있을 때는 맨 위, 떠나는 날엔 급한 것 셋(체크인·짐·반납) 다음
  if (duty) items.splice(dLeft > 0 ? 0 : 3, 0, duty);
  return (
    <TodoCard
      label="떠나기 전 할 일"
      sub={dLeft === 0 ? "오늘 출발" : `출발 D-${dLeft}`}
      storageKey={`gotrip:wrapup:${trip.id}`}
      items={withOwnTodos(items, trip.checklists)}
      foot={
        buy.length > 0 && onGoChecklist && (
          <button type="button" onClick={onGoChecklist} className="pressable w-full min-h-11 mt-1 pt-1 flex items-center gap-2.5 border-t border-[var(--color-line)] text-left">
            <ShoppingBasket aria-hidden className="mx-0.5 w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
            <span className="flex-1 min-w-0 text-body-s">
              못 산 것 {buy.length}개
              <span className="block truncate text-micro text-[var(--color-text-3)]">{buy.map((c) => c.text).join(" · ")}</span>
            </span>
            <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
          </button>
        )
      }
      onOwn={(id, text) => {
        haptic();
        update.mutate({ id, done: true });
        toast({ variant: "success", title: "준비물에서 체크했어", description: text, action: { label: "되돌리기", onClick: () => update.mutate({ id, done: false }) } });
      }}
    />
  );
}

// 도착 후 할 일 — 1주 넘는 여행의 첫 이틀.
export function Arrival({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  if (trip.days.length < 7 || todayIdx < 0 || todayIdx > 1) return null;
  return (
    <TodoCard
      label="도착 후 할 일"
      sub={todayIdx === 0 ? "첫날" : "둘째 날"}
      storageKey={`gotrip:arrival:${trip.id}`}
      items={arrivalItems(trip.timezone, { garbage: parseGarbage(trip.notes).length > 0, wifi: !!noteValue(trip.notes, WIFI_KEY) })}
    />
  );
}

// 오늘 밤 묵을 숙소 예약이 없음 — 숙소를 넣어 두는 사람에게만 (도시를 옮기는 날·연장한 기간)
// 메모에 '무료 취소 3/10까지'라고 적어 둔 예약 — 마감이 다가오면 (지나면 취소 수수료).
// 출발 전엔 2주 전부터, 여행 중엔 일주일 전부터 (여행 중에 잡은 다음 숙소).
export function CancelDue({ trip, withinDays, onGoBooking, className = "mb-4" }: { trip: TripDetail; withinDays: number; onGoBooking?: () => void; className?: string }) {
  const hydrated = useHydrated();
  if (!hydrated) return null;
  const today = localDateIn(trip.timezone);
  const due = trip.bookings
    .flatMap((b) => {
      const c = freeCancelDaysLeft(b, today);
      return c && c.left <= withinDays ? [{ b, ...c }] : [];
    })
    .sort((a, b) => a.left - b.left);
  if (due.length === 0) return null;
  return (
    <button
      type="button"
      onClick={onGoBooking}
      className={cn("pressable w-full text-left rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-4 flex flex-col gap-1", className)}
    >
      <span className="text-caption font-semibold text-[var(--color-text-3)]">무료 취소 마감</span>
      {due.map(({ b, date, left }) => (
        <span key={b.id} className="flex items-baseline gap-2 text-body-s min-w-0">
          <span className="shrink-0 font-mono tabular-nums font-semibold text-[var(--color-amber)]">{left === 0 ? "오늘" : `D-${left}`}</span>
          <span className="min-w-0 truncate">{b.title}</span>
          <span className="shrink-0 ml-auto text-micro text-[var(--color-text-3)] tabular-nums">{formatDayMarker(date)}</span>
        </span>
      ))}
    </button>
  );
}

export function NoStayTonight({ trip, todayIdx, onGoBooking }: { trip: TripDetail; todayIdx: number; onGoBooking?: () => void }) {
  // 화면이 붙은 뒤에만 — 예전 방식(기기 시간대) 예약은 서버(UTC)와 날짜가 달라질 수 있음
  const hydrated = useHydrated();
  const day = trip.days[todayIdx];
  if (!hydrated || !day) return null;
  if (hasStayTonight(trip.startDate, trip.endDate, trip.bookings, day.date.slice(0, 10)) !== false) return null;
  return (
    <button
      type="button"
      onClick={onGoBooking}
      className="pressable mb-4 w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-amber)_45%,var(--color-line))] bg-[var(--color-surface)] text-left"
    >
      <House aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-amber)]" />
      <span className="flex-1 min-w-0 text-body-s">
        오늘 밤 숙소 예약이 없어
        <span className="block text-micro text-[var(--color-text-3)]">예약했으면 예약 탭에 넣어 둬 — 체크인·주소가 여기 떠</span>
      </span>
      <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
    </button>
  );
}

// 벚꽃 시기 — 일본 3월 체류. 오늘 있는 지역(regionOn) 에서 가까운 대도시의 평년 개화·만개, 오늘이 어느 단계인지.
// 평년값이라 해마다 1~2주 차이 → 예보 링크.
export function SakuraSeason({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const day = trip.days[todayIdx];
  const allWeather = useTripWeather(trip);
  const weather = allWeather[trip.days[todayIdx + 1]?.date.slice(0, 10) ?? ""];
  const sunset = allWeather[day?.date.slice(0, 10) ?? ""]?.sunset;
  if (!day || trip.timezone !== "Asia/Tokyo") return null;
  // 그날 있는 지역 (오늘 장소 → 없으면 앞날) — 당일치기·도쿄→교토 이동도 맞게
  const date = day.date.slice(0, 10);
  const near = regionOn(trip, date) ?? null;
  const s = sakuraOn(day.date.slice(0, 10), near);
  if (!s) return null;
  const line =
    s.phase === "soon"
      ? `평년이면 개화까지 ${s.days}일`
      : s.phase === "blooming"
        ? "평년이면 피기 시작할 때"
        : s.phase === "full"
          ? "평년 만개 무렵 — 꽃구경 가기 좋은 때"
          : "평년이면 지기 시작 — 꽃잎 흩날리는 때";
  // 만개 뒤 비바람이면 하루 만에 많이 짐 — 내일 비 소식이면 오늘 가 보라고
  const rainTomorrow = (s.phase === "full" || s.phase === "falling") && isWet(weather) && !isWet(allWeather[date]);
  return (
    <div className="mb-4 flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)]">
      <Flower2 aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-danger)]" />
      <span className="flex-1 min-w-0 text-body-s">
        벚꽃 · <b>{line}</b>
        {rainTomorrow && <span className="block text-micro text-[var(--color-cyan)]">내일 비 소식 — 꽃이 질 수 있어, 꽃구경은 오늘</span>}
        {s.phase === "full" && sunset && (
          <span className="block text-micro text-[var(--color-text-3)]">일몰 {sunset} 뒤엔 밤 벚꽃(夜桜) 라이트업 하는 곳도</span>
        )}
        <span className="block text-micro text-[var(--color-text-3)] tabular-nums">
          {s.city} 평년 개화 {s.bloom} · 만개 {s.full} — 해마다 1~2주 차이
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-micro" aria-label={`${s.city} 꽃구경 명소`}>
          {s.spots.map(([name, q]) => (
            <a
              key={q}
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable tap-target py-1 text-[var(--color-cyan)] underline-offset-2 hover:underline"
            >
              {name}
            </a>
          ))}
        </span>
      </span>
      <a
        href={SAKURA_FORECAST_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="pressable tap-target shrink-0 inline-flex items-center text-micro text-[var(--color-cyan)]"
      >
        올해 예보
        <ChevronRight aria-hidden className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}

// 꽃가루 — 일본 2–4월은 삼나무·편백 꽃가루 철. 맑은 날(바람·기온 오르는 날)에 가장 많이 날려서 그날만 한 줄.
export function PollenDay({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const day = trip.days[todayIdx];
  const weather = useTripWeather(trip)[day?.date.slice(0, 10) ?? ""];
  const month = Number(day?.date.slice(5, 7));
  if (!day || trip.timezone !== "Asia/Tokyo" || month < 2 || month > 4) return null;
  if (!isSunny(weather)) return null;
  return (
    <div className="mb-4 flex items-center gap-3 px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-line)]">
      <span className="flex-1 min-w-0 text-body-s">
        맑은 날 — 꽃가루 많이 날려
        <span className="block text-micro text-[var(--color-text-3)]">마스크·안약, 들어오기 전에 겉옷 털기</span>
      </span>
      <a
        href="https://tenki.jp/pollen/"
        target="_blank"
        rel="noopener noreferrer"
        className="pressable tap-target shrink-0 inline-flex items-center text-micro text-[var(--color-cyan)]"
      >
        꽃가루 예보
        <ChevronRight aria-hidden className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}

// 메모에 '예약 필요' 인 곳이 2주 안 일정에 있으면 (출발 전엔 여행 전체; 팀랩·인기 식당은 1~2주 전에 참) — 인기 식당·전망대는 며칠 전에 참. '예약했어' 는 메모에 '예약 완료' 줄 추가.
export function ReservationDue({ trip, todayIdx, now, className = "mb-4" }: { trip: TripDetail; todayIdx: number; now: Date; className?: string }) {
  const updatePlace = useUpdatePlace(trip.id);
  // '예약 넣기' — 예약 탭으로 안 가고 여기서 식당·체험 예약을 (시각·예약번호까지 남기려면)
  const [reserving, setReserving] = useState<{ title: string; date?: string; time?: string; location?: string } | null>(null);
  const { show } = useToast();
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const due: { place: TripDetail["places"][number]; dayIdx: number }[] = [];
  const seen = new Set<number>();
  const wall = wallClockNow(trip.timezone, now);
  // 출발 전(todayIdx < 0)이면 여행 전체 — 인기 식당·팀랩은 몇 주 전에 마감
  trip.days.slice(Math.max(todayIdx, 0), todayIdx < 0 ? undefined : todayIdx + 15).forEach((d, k) => {
    for (const it of d.items) {
      const p = placeById.get(it.placeId);
      if (k === 0 && todayIdx >= 0 && it.startTime && computeItemTimeState(it.startTime, (it.durationMin ?? 60) + 120, d.date, now, trip.timezone) === "past") continue; // 오늘 두 시간 넘게 지난 일정
      // 예약 탭에 같은 이름의 식당·체험 예약이 있으면 이미 한 것
      if (p && !it.visitedAt && !seen.has(p.id) && needsReservation(p.notes) && !reservedFor(trip.bookings, [p.name, p.alias])) {
        seen.add(p.id);
        due.push({ place: p, dayIdx: Math.max(todayIdx, 0) + k });
      }
    }
  });
  // 출발 전엔 날짜 미정으로 모아 둔 곳도 — 예약 날짜가 방문 날을 정함 (dayIdx -2 = 미정)
  if (todayIdx < 0) {
    const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
    for (const p of trip.places) if (!assigned.has(p.id) && needsReservation(p.notes) && !reservedFor(trip.bookings, [p.name, p.alias])) due.push({ place: p, dayIdx: -2 });
  }
  if (due.length === 0) return null;
  // 메모의 '예약 오픈: 2/10' — 판매 시작일 (지브리는 전달 10일). 날짜가 있는 곳을 이른 순으로 위에
  const today = wall?.slice(0, 10);
  const rows = due
    .map((d) => ({ ...d, opens: reservationOpens(d.place.notes, (d.dayIdx >= 0 ? trip.days[d.dayIdx] : trip.days[0]).date.slice(0, 10)) }))
    .sort((a, b) => (a.opens ?? "9999").localeCompare(b.opens ?? "9999"));
  return (
    <section aria-label="예약 확인" className={cn(className, "rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--color-amber)_45%,var(--color-line))] bg-[var(--color-surface)] px-3 py-2.5")}>
      <div className="flex items-baseline gap-2 text-caption font-semibold text-[var(--color-amber)]">
        <span className="flex-1 min-w-0">미리 예약할 곳</span>
        {/* 다가올 예약 오픈일 — 앱을 안 열어도 그날 아침 캘린더가 알려 주게 (.ics: 종일 일정 + 09:00 알림) */}
        {today && rows.some((r) => r.opens && r.opens >= today) && (
          <a href={`/api/trips/${trip.id}/calendar`} className="pressable tap-target shrink-0 text-micro font-normal text-[var(--color-cyan)]">
            오픈일 캘린더에
          </a>
        )}
      </div>
      <ul className="mt-0.5 -mb-1">
        {rows.slice(0, todayIdx < 0 ? 8 : 4).map(({ place, dayIdx, opens }) => (
          <li key={place.id} className="flex flex-wrap items-center gap-x-2 text-body-s min-w-0">
            <span className="shrink-0 font-mono text-micro tabular-nums text-[var(--color-text-3)]">
              {dayIdx === -2 ? "미정" : dayIdx === todayIdx ? "오늘" : `D${dayIdx + 1}`}
            </span>
            {/* 이름에 최소 폭 — 못 들어가면 버튼이 아랫줄로 */}
            <span className="truncate flex-1 min-w-32">{placeLabel(place)}</span>
            {/* 판매 시작일 — 당일은 빨강으로 */}
            {opens && today && (
              <span className={cn("shrink-0 text-micro font-semibold tabular-nums", opens === today ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]")}>
                {opens === today ? "오늘 예약 오픈" : opens < today ? "예약 열림" : `${+opens.slice(5, 7)}.${+opens.slice(8, 10)} 오픈`}
              </span>
            )}
            <span className="ml-auto shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setReserving({
                  title: placeLabel(place),
                  date: dayIdx >= 0 ? trip.days[dayIdx].date.slice(0, 10) : undefined,
                  // 일정에 시각을 정해 뒀으면 그 시각으로
                  time: (dayIdx >= 0 && trip.days[dayIdx].items.find((it) => it.placeId === place.id)?.startTime) || undefined,
                  location: place.address ?? undefined,
                })
              }
              className="pressable shrink-0 h-10 px-1.5 text-micro text-[var(--color-cyan)]"
            >
              예약 넣기
            </button>
            <button
              type="button"
              onClick={() => {
                const before = place.notes;
                updatePlace.mutate({ id: place.id, notes: `${before ?? ""}\n예약 완료` });
                haptic();
                show({
                  variant: "success",
                  title: `${placeLabel(place)} — 메모에 '예약 완료'`,
                  action: { label: "되돌리기", onClick: () => updatePlace.mutate({ id: place.id, notes: before }) },
                });
              }}
              className="pressable shrink-0 h-10 pl-1.5 text-micro font-semibold text-[var(--color-cyan)]"
            >
              예약했어
            </button>
            </span>
          </li>
        ))}
      </ul>
      {rows.length > (todayIdx < 0 ? 8 : 4) && (
        <div className="mt-1 text-micro text-[var(--color-text-3)]">외 {rows.length - (todayIdx < 0 ? 8 : 4)}곳</div>
      )}
      <BookingDialog
        tripId={trip.id}
        open={!!reserving}
        onOpenChange={(v) => !v && setReserving(null)}
        mode={{ kind: "create", preset: reserving ?? undefined }}
      />
    </section>
  );
}
