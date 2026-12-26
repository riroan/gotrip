"use client";

// Day 한 칸 — 헤더(접기/펼치기) + 아이템 목록 + "+ 장소 추가" 버튼.
// dnd-kit useDroppable 사용하므로 plan-view 의 DndContext 안에서 렌더되어야 함.
//
// callback prop 들이 모두 "인자 받는" 형태 — 자식이 자기 day.id 로 호출.
// 부모가 useCallback 으로 안정화하면 React.memo 가 props 같을 때 skip 가능.
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { AlarmClock, ArrowLeftRight, CalendarArrowDown, CalendarDays, CheckCheck, ChevronDown, ChevronRight, Clock, Ellipsis, Flower2, Hourglass, Landmark, Map as MapIcon, PencilLine, Plus, Route, Share, TrainFront, Wallet, type LucideIcon } from "lucide-react";
import { areasIn } from "@/lib/areas";
import { hasSpot, spotsIn } from "@/lib/city-spots";
import { courseFor } from "@/lib/day-courses";
import { useShareText } from "@/lib/hooks/use-share-text";
import { dayRouteLink, dayShareText } from "@/lib/day-share";
import { BookingDialog } from "./sheets";
import { HotelIcon, PlaneIcon, ReserveIcon, TrainIcon } from "./booking-icons";
import { WeatherIcon } from "@/components/weather-icon";
import { Fragment, memo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { isIndoor, isOutdoor, isWet, type DayWeather } from "@/lib/weather";
import {
  computeItemTimeState,
  stayMinutes,
  dayMarker,
  type ItemTimeState,
} from "./plan-view-helpers";
import { DayItemRow } from "./plan-view-day-item-row";
import { cashOnly, irregularClosed, closesBeforeEnd, minutesToClose, museumMaybeClosed, fitHours, noHoursThatDay, needsReservation, openHours, outsideHours } from "@/lib/weekday-notes";
import { shutLabel, shutOn, shutOnDay } from "@/lib/year-end";
import { haversineKm, formatKm } from "@/lib/geo";
import { outOfOrderIds, daySpan, suggestStartTime } from "@/lib/time-order";
import { freeGap, gapLabel, scheduleClash, travelMinutes } from "@/lib/day-plan";
import { bookingEventsOn, reservedFor, wallClockNow } from "@/lib/booking-time";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui";
import { placeLabel } from "@/lib/place-label";
// 여행 기록 v2 Stage 2 일기 — 일단 UI 숨김. 백엔드(Day.notes·useUpdateDayNotes·/api/days/[id])
// + DayJournal 컴포넌트 코드 다 살아있음. 다시 켜려면 이 import 와 아래 <DayJournal/> 두 줄
// uncomment.
// import { DayJournal } from "./plan-view-day-journal";

function DayBoxImpl({
  day,
  dayNumber,
  accent,
  isToday,
  past = false,
  holiday,
  sakuraFull,
  moveTo,
  moveRoute,
  home,
  city,
  moveBooked,
  tripTitle,
  spent,
  timeZone,
  isCollapsed,
  onToggleCollapse,
  placeById,
  selectedPlaceId,
  onRegisterRowRef,
  onFocusMap,
  onEditItem,
  onDeletePlace,
  onAddPlace,
  now,
  recordMode,
  onToggleVisited,
  onAllVisited,
  onSetRating,
  onOptimize,
  onSortByTime,
  onFitTime,
  bookings,
  hideBookingChips,
  unassignedPlaces,
  onAssignPlace,
  weather,
  swapWithId,
  swapWithN,
  onSwapDays,
  onEditTitle,
  onPickSpots,
  onPickSwap,
  onShift,
  onFillTimes,
  onDelay,
  gapPlaces,
  compactEmpty,
  tripId,
}: {
  day: TripDetail["days"][number];
  dayNumber: number;
  accent: string;
  isToday: boolean;
  /** 이미 지난 날 — 휴무·겹침·예약 경고는 이제 소용없음 */
  past?: boolean;
  /** 여행지 공휴일·연휴 (lib/holidays) */
  holiday?: { name: string; kind: "holiday" | "season" } | null;
  /** 일본: 평년 벚꽃 만개 무렵 (lib/sakura) */
  sakuraFull?: boolean;
  /** 전날과 다른 지역(80km+)으로 옮기는 날 — '교토로 이동' */
  moveTo?: string;
  // 그 이동의 대중교통 경로 (구글 지도) — 어느 열차를 탈지·얼마나 걸리는지 보고 예약
  moveRoute?: string;
  // 그날 밤 묵는 도시 — 여러 도시를 도는 여행에서만 (빈 날이 어느 도시인지)
  city?: string;
  // 그날 밤 묵는 숙소 — 빈 날의 "날짜 미정에서 고르기"를 숙소에서 가까운 순으로
  home?: { lat: number | null; lng: number | null };
  /** 그날 교통편(열차·항공) 예약이 있는지 — 없으면 경고 */
  moveBooked?: boolean;
  /** '이 날 일정 보내기' 글 머리 */
  tripTitle?: string;
  /** 그날 쓴 돈 (요약 줄에) */
  spent?: string;
  /** 여행지 시간대 — 지금/지난 일정 판정 */
  timeZone?: string;
  /** 2주+ 여행: 빈 Day 의 '장소 추가' 를 낮게 — 한 달 치 빈 날이 화면을 다 차지하지 않게 */
  compactEmpty?: boolean;
  /** 비 예보 + 야외 일정: 통째로 바꿀 맑은 날 (plan-view 계산) */
  swapWithId?: number;
  swapWithN?: number;
  onSwapDays?: (a: number, b: number) => void;
  /** 다른 날과 맞바꾸기 (고르는 시트 열기) · 이 날부터 하루씩 미루기 · 빈 시작 시각 채우기 */
  onPickSwap?: (dayId: number) => void;
  /** 하루 이름 고치기 (시트 열기) */
  onEditTitle?: (dayId: number) => void;
  /** 하루 이름에 적은 동네의 대표 명소에서 고르기 */
  onPickSpots?: (dayId: number) => void;
  onShift?: (dayId: number) => void;
  onFillTimes?: (dayId: number) => void;
  /** 오늘만: 남은 일정 30분 늦추기 */
  onDelay?: (dayId: number) => void;
  /** 일정 사이 빈 시간에 끼워 넣을 후보 (날짜 미정 장소) */
  gapPlaces?: TripDetail["places"];
  isCollapsed: boolean;
  onToggleCollapse: (dayId: number) => void;
  placeById: Map<number, TripDetail["places"][number]>;
  selectedPlaceId: number | null;
  tripId: number;
  // 부모(plan-view) 가 placeId → row HTMLLIElement 매핑을 들고 자동 스크롤에 사용.
  // (placeId, el | null) 시그니처로 자식이 직접 호출 → DayBox 안의 람다 만들지 않음.
  onRegisterRowRef: (placeId: number, el: HTMLLIElement | null) => void;
  onFocusMap: (placeId: number) => void;
  onEditItem: (itemId: number, placeId: number) => void;
  onDeletePlace: (placeId: number, placeName: string, itemId?: number) => void;
  onAddPlace: (dayId: number) => void;
  now: Date | null;
  // 여행 기록 v2 — Today 탭에서만 true. Plan 탭은 visited/rating read-only 표시.
  recordMode?: boolean;
  onToggleVisited?: (itemId: number) => void;
  onAllVisited?: (dayId: number) => void;
  onSetRating?: (itemId: number, rating: number | null) => void;
  // Plan 탭: 하루 동선 정리 (좌표 있는 장소 3곳 이상일 때만 버튼 노출)
  onOptimize?: (dayId: number) => void;
  // 시간 순서가 뒤바뀌었을 때 "시간순 정렬"
  onSortByTime?: (dayId: number) => void;
  /** 경고 난 시각을 영업시간·예약에 맞추기 */
  onFitTime?: (itemId: number, time: string) => void;
  // Plan 탭: 그날의 예약 이벤트(항공 출발·도착, 체크인·아웃)를 Day 안에 표시. Today 탭은 별도 카드라 생략.
  bookings?: TripDetail["bookings"];
  /** 예약 줄은 숨기고 경고(예약 필요·시각 어긋남)에만 씀 */
  hideBookingChips?: boolean;
  // 그날 예보 (Open-Meteo, 16일 이내만)
  weather?: DayWeather;
  // Plan 탭: "날짜 미정" 장소를 이 Day 로 바로 가져오기
  unassignedPlaces?: TripDetail["places"];
  onAssignPlace?: (placeId: number, dayId: number, startTime?: string | null, index?: number) => void;
}) {
  const shareText = useShareText();
  // "교통편 예약 없음" 을 누르면 그날 날짜로 교통 예약 창
  const [moveOpen, setMoveOpen] = useState(false);
  // 이전 장소 → 이 장소 직선거리 (index i 의 leg = items[i-1] → items[i]). 좌표 없으면 null.
  const legs = day.items.map((it, i) => {
    if (i === 0) return null;
    const a = placeById.get(day.items[i - 1].placeId);
    const b = placeById.get(it.placeId);
    return a && b ? haversineKm(a, b) : null;
  });
  // 오늘의 지금 시각(여행지) — 이미 흘러간 빈 시간은 세지 않고, 끼워 넣는 시각도 지금 이후로
  const wallNow = now && isToday && timeZone ? (wallClockNow(timeZone, now)?.slice(11, 16) ?? null) : null;
  const startAfter = (prev: TripDetail["days"][number]["items"][number], travel: number | null) => {
    const at = suggestStartTime(prev, travel);
    return wallNow && at && at < wallNow ? suggestStartTime({ startTime: wallNow, durationMin: 0 }, travel) : at;
  };
  const totalKm = legs.reduce<number>((sum, km) => sum + (km ?? 0), 0);
  const compactRow = !!compactEmpty && !!unassignedPlaces?.length && !!onAssignPlace;
  const timeWarnIds = outOfOrderIds(day.items);
  // 그날 이 장소의 예약 시각 — 점심·저녁 두 번 예약했으면 일정 시각에 가까운 쪽
  const bookedAt = (place: TripDetail["places"][number], start: string | null): string | undefined => {
    const min = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const times = bookingEvents.filter((e) => e.booking.kind === "activity" && reservedFor([e.booking], [place.name, place.alias])).map((e) => e.time);
    return start ? times.sort((a, b) => Math.abs(min(a) - min(start)) - Math.abs(min(b) - min(start)))[0] : times[0];
  };
  // 닫힌 시각·예약과 다른 시각이면 한 번에 맞출 시각 — 오늘은 이미 지난 시각으로는 안 권함
  const fitTimeOf = (place: TripDetail["places"][number], it: TripDetail["days"][number]["items"][number], i: number): string | undefined => {
    if (past || it.visitedAt || !it.startTime) return undefined;
    const iso = day.date.slice(0, 10);
    if (shutOn(place, iso)) return undefined;
    const booked = bookedAt(place, it.startTime);
    // 앞 일정과 겹치거나 이동이 모자라면 그 뒤로 — 닫힌 시각이거나 다음 일정을 넘기면 권하지 않음
    const after = () => {
      if (!scheduleClash(day.items, i, travelMinutes(legs[i]))) return null;
      const at = suggestStartTime(day.items[i - 1], travelMinutes(legs[i]));
      const next = day.items.slice(i + 1).find((x) => x.startTime)?.startTime;
      return at && at > it.startTime! && (!next || at < next) && !outsideHours(place.notes, at, iso) && closesBeforeEnd(place.notes, at, it.durationMin, iso) == null ? at : null;
    };
    const fit = booked ? (booked === it.startTime ? null : booked) : fitHours(place.notes, it.startTime, it.durationMin, iso) ?? after();
    return fit && !(wallNow && fit <= wallNow) ? fit : undefined;
  };
  // '이대로 둘게' — 지금 순서·시간 그대로면 경고를 다시 안 띄움 (순서·시간이 바뀌면 다시 알림). 이 기기에 저장.
  const timeOrderSig = day.items.map((it) => `${it.id}@${it.startTime ?? ""}`).join(",");
  const [timeOrderOk, setTimeOrderOk] = useLocalStorageString(`gotrip:timeorder-ok:${day.id}`);
  const span = daySpan(day.items);
  const bookingEvents = bookings ? bookingEventsOn(bookings, day.date.slice(0, 10)) : [];
  const canOptimize =
    !!onOptimize &&
    !recordMode &&
    day.items.filter((it) => {
      const p = placeById.get(it.placeId);
      return p?.lat != null && p?.lng != null;
    }).length >= 3;
  // 다녀온 곳이 있으면 통째로 옮기지 않음 — 방문 기록이 엉뚱한 날로 감
  const movable = (day.items.length > 0 || !!day.title) && !day.items.some((it) => it.visitedAt);
  const share = () =>
    void shareText({
      title: `Day ${dayNumber} 일정`,
      text: dayShareText({
        tripTitle: tripTitle ?? "",
        dayNumber,
        dateLabel: dayMarker(day.date),
        dayTitle: day.title,
        items: day.items,
        placeById,
        events: bookingEvents.map((e) => ({ time: e.time, label: e.label, title: e.booking.title })),
        weather: weather ? `${weather.emoji} ${weather.max}°/${weather.min}°` : undefined,
      }),
      copied: `Day ${dayNumber} 일정을 복사했어`,
      copiedDescription: "카톡·메시지에 붙여 넣어",
    });
  const routeLink = dayRouteLink(day.items.map((it) => placeById.get(it.placeId)));
  // "하코네 당일치기" — 이름에 적은 동네에 아직 안 담은 대표 명소가 있으면
  const areas = onPickSpots ? areasIn(day.title) : [];
  // 코스는 담아 두기만 하고 이 날에 안 넣은 곳도 넣어 주니 이 날 것만 봄
  const course = areas.length > 0 ? courseFor(day.title) : null;
  // 아직 어느 날에도 안 넣은 곳 — 다른 날에 다 넣었으면 '코스로 채우기' 를 안 띄움
  let courseLeft = 0;
  if (course && day.items.length === 0) {
    const loose = new Set((unassignedPlaces ?? []).map((p) => p.id));
    const placed = [...placeById.values()].filter((p) => !loose.has(p.id));
    courseLeft = course.stops.filter((x) => !hasSpot(x.spot, placed)).length;
  }
  const seen = course ? day.items.flatMap((it) => placeById.get(it.placeId) ?? []) : [...placeById.values()];
  const spotArea = areas.length > 0 && spotsIn(areas).some((s) => !hasSpot(s, seen)) ? areas[0].name : null;
  const spotLabel = course ? `${course.name} 코스·명소` : `${spotArea} 명소에서 고르기`;
  const dayActions: { label: string; Icon: LucideIcon; run: () => void }[] = [
    ...(past && onAllVisited && day.items.some((it) => !it.visitedAt) ? [{ label: "다 다녀왔어", Icon: CheckCheck, run: () => onAllVisited(day.id) }] : []),
    ...(onEditTitle ? [{ label: day.title ? "하루 이름 바꾸기" : "하루 이름 붙이기", Icon: PencilLine, run: () => onEditTitle(day.id) }] : []),
    ...(spotArea ? [{ label: spotLabel, Icon: Landmark, run: () => onPickSpots!(day.id) }] : []),
    ...(!past && canOptimize ? [{ label: "동선 정리 — 가까운 순서로", Icon: Route, run: () => onOptimize!(day.id) }] : []),
    ...(!past && onFillTimes && day.items.some((it) => !it.startTime && !it.visitedAt)
      ? [{ label: "시작 시각 채우기", Icon: Clock, run: () => onFillTimes(day.id) }]
      : []),
    ...(!past && onDelay && day.items.some((it) => it.startTime && !it.visitedAt)
      ? [{ label: "늦었어 — 남은 일정 30분 늦추기", Icon: AlarmClock, run: () => onDelay(day.id) }]
      : []),
    ...(onPickSwap && movable ? [{ label: "다른 날과 맞바꾸기", Icon: ArrowLeftRight, run: () => onPickSwap(day.id) }] : []),
    ...(!past && onShift && movable ? [{ label: "여기부터 하루씩 미루기", Icon: CalendarArrowDown, run: () => onShift(day.id) }] : []),
    // 동행·가족에게 "오늘 여기 가"
    ...(tripTitle && (day.items.length > 0 || bookingEvents.length > 0) ? [{ label: "이 날 일정 보내기", Icon: Share, run: share }] : []),
  ];
  // 한 달 계획의 빈 날은 한 줄 — 날짜·이름·추가 버튼만 (예전엔 빈 날마다 118px, 서른 날이면 다섯 화면)
  const slim = !!compactEmpty && !!onEditTitle && !recordMode && !isToday && day.items.length === 0 && bookingEvents.length === 0;
  // 날짜 미정에서 고르기 — 이 날 장소와 가까운 순 (동선), 좌표 없는 건 뒤로, 순서 유지
  const assignItems = () =>
    (unassignedPlaces ?? [])
      .map((p) => {
        const kms = day.items.map((it) => {
          const o = placeById.get(it.placeId);
          return o ? haversineKm(p, o) : null;
        }).filter((k): k is number => k != null);
        // 빈 날(계획 세울 때 대부분)은 그날 묵는 숙소에서의 거리로 — 예전엔 기준이 없어 순서도 거리도 안 나왔음
        const fromHome = kms.length === 0 && home ? haversineKm(p, home) : null;
        return { p, km: kms.length ? Math.min(...kms) : fromHome, fromHome: fromHome != null };
      })
      .sort((a, b) => (a.km == null ? (b.km == null ? 0 : 1) : b.km == null ? -1 : a.km - b.km))
      .map(({ p, km, fromHome }) => (
        <MenuItem key={p.id} onSelect={() => onAssignPlace?.(p.id, day.id)}>
          {placeLabel(p)}
          {km != null && <span className="ml-1.5 text-micro text-[var(--color-text-3)] tabular-nums">{fromHome && "숙소에서 "}{formatKm(km)}</span>}
          {shutOn(p, day.date.slice(0, 10)) && (
            <span className="ml-1.5 text-micro font-semibold text-[var(--color-danger)]">이 날 휴무</span>
          )}
          {isWet(weather) && isOutdoor(p) && (
            <span className="ml-1.5 text-micro text-[var(--color-cyan)]">비 예보 · 야외</span>
          )}
          {timeZone === "Asia/Tokyo" && museumMaybeClosed(p, day.date.slice(0, 10)) ? (
            <span className="ml-1.5 text-micro font-semibold text-[var(--color-amber)]">휴관일 듯</span>
          ) : (
            isWet(weather) &&
            isIndoor(p) &&
            !shutOn(p, day.date.slice(0, 10)) && (
              <span className="ml-1.5 text-micro text-[var(--color-cyan)]">실내 — 비 와도 OK</span>
            )
          )}
        </MenuItem>
      ));
  const plusClass =
    "pressable tap-target shrink-0 -mr-1 w-9 h-9 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]";
  return (
    <DropSection id={`day-${day.id}`} accent={accent} isToday={isToday} slim={slim}>
      {slim && (
        <header className="flex items-center gap-1 px-1">
          <button
            type="button"
            onClick={() => onEditTitle!(day.id)}
            aria-label={`Day ${dayNumber} ${day.title ? `${day.title} — 이름 바꾸기` : "이름 붙이기"}`}
            className="pressable flex-1 min-w-0 min-h-9 flex items-center gap-2.5 text-left"
          >
            <span className="font-mono text-caption tracking-[0.14em] font-bold whitespace-nowrap" style={{ color: accent }}>
              DAY {String(dayNumber).padStart(2, "0")}
            </span>
            <span className="text-body-s text-[var(--color-text-2)] whitespace-nowrap">{dayMarker(day.date)}</span>
            {day.title ? (
              <span className="min-w-0 text-body-s font-semibold line-clamp-2 break-words">{day.title}</span>
            ) : (
              city && <span className="min-w-0 truncate text-micro text-[var(--color-text-4)]">{city}</span>
            )}
          </button>
          {unassignedPlaces?.length || spotArea || (day.title && onPickSwap) ? (
            <Menu>
              <MenuTrigger asChild>
                <button type="button" aria-label={`Day ${dayNumber} 에 추가`} className={plusClass}>
                  <Plus aria-hidden className="w-5 h-5" />
                </button>
              </MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={() => onAddPlace(day.id)}>
                  <Plus aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                  새 장소 찾아 넣기
                </MenuItem>
                {spotArea && (
                  <MenuItem onSelect={() => onPickSpots!(day.id)}>
                    <Landmark aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                    {spotLabel}
                  </MenuItem>
                )}
                {day.title && onPickSwap && (
                  <MenuItem onSelect={() => onPickSwap(day.id)}>
                    <ArrowLeftRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                    다른 날과 맞바꾸기
                  </MenuItem>
                )}
                {!!unassignedPlaces?.length && <p className="px-3 pt-2 pb-1 text-micro text-[var(--color-text-4)]">날짜 미정에서 고르기</p>}
                {assignItems()}
              </MenuContent>
            </Menu>
          ) : (
            <button type="button" onClick={() => onAddPlace(day.id)} aria-label={`Day ${dayNumber} 에 장소 추가`} className={plusClass}>
              <Plus aria-hidden className="w-5 h-5" />
            </button>
          )}
        </header>
      )}
      {/* 이름만 적은 날 — 순서대로 넣을 코스가 있으면 바로 */}
      {slim && course && spotArea && courseLeft > 0 && (
        <button type="button" onClick={() => onPickSpots!(day.id)} className="pressable w-full min-h-9 px-1 flex items-center gap-1.5 text-left text-caption text-[var(--color-cyan)]">
          <Route aria-hidden className="w-4 h-4 shrink-0" />
          <span className="min-w-0 truncate">{course.name} 코스로 채우기</span>
          <span className="shrink-0 text-[var(--color-text-3)] tabular-nums">{courseLeft}곳</span>
        </button>
      )}
      {!slim && (
      <header className="flex items-baseline justify-between px-1 pb-2.5">
        <button
          type="button"
          onClick={() => onToggleCollapse(day.id)}
          // tap-target: Day 헤더 인라인 내용은 baseline 정렬이라 시각 사이즈가 작음 → 모바일 hit area 보장.
          className="tap-target flex items-baseline gap-2.5 text-left flex-1 min-w-0 py-1"
          aria-expanded={!isCollapsed}
          aria-label={`Day ${dayNumber} ${isCollapsed ? "펼치기" : "접기"}`}
        >
          <ChevronDown
            aria-hidden
            strokeWidth={2.5}
            className={cn("w-4 h-4 shrink-0 transition-transform", isCollapsed ? "-rotate-90" : "rotate-0")}
            style={{ color: accent }}
          />
          <span
            className="font-mono text-caption tracking-[0.14em] font-bold whitespace-nowrap"
            style={{ color: accent }}
          >
            DAY {String(dayNumber).padStart(2, "0")}
          </span>
          <span className="text-body-s text-[var(--color-text-2)] whitespace-nowrap">
            {dayMarker(day.date)}
          </span>
          {isToday && (
            <span className="font-mono text-micro tracking-wider font-bold px-1.5 py-0.5 rounded bg-[var(--color-cyan)] text-[var(--color-app)]">
              TODAY
            </span>
          )}
          {/* 좁은 폰에선 TODAY 배지 옆에 자리가 없어 "오카…" 로 잘림 — 오늘은 생략 */}
          {city && <span className={cn("min-w-0 truncate text-micro text-[var(--color-text-4)]", isToday && "max-[359px]:hidden")}>{city}</span>}
        </button>
        {/* 이 날 통째로 하는 일 — 동선 정리·시각 채우기·맞바꾸기·미루기·보내기 */}
        {!isCollapsed && dayActions.length > 0 && (
          <Menu>
            <MenuTrigger asChild>
              <button
                type="button"
                aria-label={`Day ${dayNumber} 메뉴`}
                className="pressable tap-target shrink-0 ml-2 -mr-1 self-center w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
              >
                <Ellipsis aria-hidden className="w-5 h-5" />
              </button>
            </MenuTrigger>
            <MenuContent>
              {dayActions.map((a) => (
                <MenuItem key={a.label} onSelect={a.run}>
                  <a.Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                  {a.label}
                </MenuItem>
              ))}
              {routeLink && (
                <MenuItem href={routeLink}>
                  <MapIcon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                  구글 지도로 하루 동선 보기
                </MenuItem>
              )}
            </MenuContent>
          </Menu>
        )}
      </header>
      )}
      {day.title && !slim && (
        <button
          type="button"
          onClick={() => onEditTitle?.(day.id)}
          disabled={!onEditTitle}
          aria-label={`하루 이름 ${day.title}${onEditTitle ? " — 바꾸기" : ""}`}
          className="pressable block w-full text-left px-1 -mt-1.5 pb-2 text-body font-semibold break-words disabled:cursor-default"
        >
          {day.title}
        </button>
      )}
      {/* 하루 요약 — 헤더 한 줄에 다 넣으면 좁은 폰에서 날짜와 겹쳐서 별도 줄로 */}
      {holiday && (
        <div
          className={cn(
            "px-1 -mt-1 pb-1.5 flex items-center gap-1 text-micro font-semibold",
            holiday.kind === "holiday" ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]",
          )}
        >
          <CalendarDays aria-hidden className="w-3.5 h-3.5" />
          {holiday.name}
        </div>
      )}
      {/* 접힌 Day 에도 어디 가는지 — '모두 접기' 가 한 달 일정표가 되게 */}
      {isCollapsed && day.items.length > 0 && (
        <p className="px-1 -mt-1 pb-1.5 truncate text-caption text-[var(--color-text-2)]">
          {day.items
            .map((it) => placeById.get(it.placeId))
            .filter((p) => p != null)
            .map(placeLabel)
            .join(" · ")}
        </p>
      )}
      {/* 접힌 Day — 휴무일에 걸린 곳이 있으면 펼치지 않아도 보이게 (한 달 일정은 대부분 접어 둠) */}
      {isCollapsed &&
        (() => {
          const iso = day.date.slice(0, 10);
          const shut = day.items.filter((it) => !past && !it.visitedAt && shutOnDay(placeById.get(it.placeId), iso));
          if (shut.length === 0) return null;
          return (
            <div className="px-1 -mt-1 pb-1.5 text-micro font-semibold text-[var(--color-danger)] truncate">
              휴무일에 걸린 곳 {shut.length} — {shut.map((it) => placeLabel(placeById.get(it.placeId)!)).join(" · ")}
            </div>
          );
        })()}
      {moveTo && (
        <div
          className={cn(
            "px-1 -mt-1 pb-1.5 flex items-center gap-1 text-micro font-semibold",
            moveBooked ? "text-[var(--color-cyan)]" : "text-[var(--color-amber)]",
          )}
        >
          <TrainFront aria-hidden className="w-3.5 h-3.5" />
          {moveTo}
          {!moveBooked && (
            <button type="button" onClick={() => setMoveOpen(true)} className="pressable tap-target tap-text underline decoration-dotted underline-offset-2">
              — 교통편 예약 없음
            </button>
          )}
          {moveRoute && (
            <a
              href={moveRoute}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable tap-target shrink-0 ml-auto inline-flex items-center font-normal text-[var(--color-text-3)]"
            >
              경로
              <ChevronRight aria-hidden className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}
      {sakuraFull && (
        <div className="px-1 -mt-1 pb-1.5 flex items-center gap-1 text-micro font-semibold text-[var(--color-danger)]">
          <Flower2 aria-hidden className="w-3.5 h-3.5" />
          평년 벚꽃 만개 무렵
        </div>
      )}
      {(day.items.length > 0 || weather || spent) && (
        <div className="px-1 -mt-1.5 pb-2 flex items-center gap-2 text-micro font-mono text-[var(--color-text-4)] tabular-nums">
          <span className="flex-1 min-w-0">
          {weather && (
            <span title={weather.label} aria-label={`${weather.label} 최고 ${weather.max}도 최저 ${weather.min}도`}>
              <WeatherIcon label={weather.label} />{" "}
              <span className="text-[var(--color-text-3)]">{weather.max}°</span>/{weather.min}°
              {/* 하루 종일 오는 비가 아니면 시간대 — 비 오기 전·그친 뒤로 외출 */}
              {isToday && weather.rain && !(weather.rain.from <= 8 && weather.rain.to >= 21) && (
                <span className="text-[var(--color-cyan)]"> · 비 {weather.rain.from}–{weather.rain.to + 1}시</span>
              )}
              {isToday && weather.sunset && <> · 일몰 {weather.sunset}</>}
            </span>
          )}
          {day.items.length > 0 && (
            <>
              {/* 줄이 꺾이면 '·' 이 다음 줄 앞에 — 줄 끝에 '·' 만 남았음 */}
              {weather && " ·\u00A0"}
              {/* 지난 날엔 몇 시부터 몇 시였는지보다 다녀온 곳·쓴 돈 */}
              {span && !past ? <>{span} · </> : null}
              {day.items.length}곳
              {past && (() => {
                const n = day.items.filter((it) => it.visitedAt).length;
                return n > 0 ? <span className="text-[var(--color-cyan)]"> · {n === day.items.length ? "다 다녀옴" : `${n}곳 다녀옴`}</span> : null;
              })()}
              {totalKm >= 0.05 && <> · {formatKm(totalKm)}</>}
              {/* 비 예보인데 공원·정원 같은 야외가 있으면 — 맑은 날과 바꿀지 */}
              {(() => {
                if (past || !isWet(weather)) return null;
                const n = day.items.filter((it) => {
                  const p = placeById.get(it.placeId);
                  return p && !it.visitedAt && isOutdoor(p);
                }).length;
                if (n === 0) return null;
                return (
                  <span className="text-[var(--color-cyan)]">
                    {" "}· 비 예보에 야외 {n}곳
                    {swapWithId != null && onSwapDays && (
                      <>
                        {" "}·{" "}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSwapDays(day.id, swapWithId);
                          }}
                          className="pressable tap-target font-semibold underline underline-offset-2"
                        >
                          ↔ Day {swapWithN}(맑음) 바꾸기
                        </button>
                      </>
                    )}
                  </span>
                );
              })()}
            </>
          )}
          {spent && (
            <>
              {/* 지갑 아이콘이 구분점 노릇 — "·"를 넣으면 좁은 폭에서 줄 끝에 점만 남음 */}
              {(day.items.length > 0 || weather) && " "}
              {/* 아이콘·금액이 줄바꿈으로 떨어지지 않게 한 덩어리 */}
              <span className="whitespace-nowrap text-[var(--color-text-3)]">
                <Wallet aria-label="쓴 돈" className="inline w-3 h-3 align-[-0.1em]" /> {spent}
              </span>
            </>
          )}
          </span>
        </div>
      )}

      {/* 일기 UI 숨김 — 위 import 주석과 같이 풀어주면 복귀.
      {!isCollapsed && (
        <DayJournal tripId={tripId} dayId={day.id} notes={day.notes} />
      )}
      */}

      {!isCollapsed && !slim && (
        <>
          {!hideBookingChips && bookingEvents.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-1.5" aria-label={`Day ${dayNumber} 예약`}>
              {bookingEvents.map(({ booking, label, time }) => (
                <li
                  key={`${booking.id}-${label}`}
                  className="inline-flex [&>svg]:shrink-0 max-w-full items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] text-micro bg-[var(--color-elevated)] border border-[var(--color-line)]"
                >
                  {booking.kind === "flight" ? (
                    <PlaneIcon className="w-3.5 h-3.5" />
                  ) : booking.kind === "stay" ? (
                    <HotelIcon className="w-3.5 h-3.5" />
                  ) : booking.kind === "activity" ? (
                    <ReserveIcon className="w-3.5 h-3.5" />
                  ) : (
                    <TrainIcon className="w-3.5 h-3.5" />
                  )}
                  <span className="shrink-0 font-mono tabular-nums font-semibold">{time}</span>
                  <span className="shrink-0 whitespace-nowrap text-[var(--color-text-3)]">{label}</span>
                  <span className="truncate min-w-0">{booking.title}</span>
                </li>
              ))}
            </ul>
          )}
          {!past && timeWarnIds.size > 0 && timeOrderSig !== timeOrderOk && (
            <div
              role="status"
              className="mb-2 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 px-3 py-2 rounded-[var(--radius-md)] text-caption bg-[color-mix(in_oklab,var(--color-amber)_10%,transparent)] border border-[color-mix(in_oklab,var(--color-amber)_35%,var(--color-line))]"
            >
              <span className="flex-[1_1_11rem] text-[var(--color-text-2)]">시간 순서가 뒤바뀐 일정이 있어</span>
              {onSortByTime && (
                <button
                  type="button"
                  onClick={() => onSortByTime(day.id)}
                  className="pressable tap-target shrink-0 font-semibold text-[var(--color-amber)] px-1.5 h-7 rounded-[var(--radius-sm)] hover:bg-[var(--color-elevated)]"
                >
                  시간순 정렬
                </button>
              )}
              <button
                type="button"
                onClick={() => setTimeOrderOk(timeOrderSig)}
                className="pressable tap-target shrink-0 text-[var(--color-text-3)] px-1.5 h-7 rounded-[var(--radius-sm)] hover:bg-[var(--color-elevated)]"
              >
                이대로 둘게
              </button>
            </div>
          )}
          {day.items.length > 0 && (
            <ul className="space-y-1.5">
              {day.items.map((it, i) => {
                const place = placeById.get(it.placeId);
                if (!place) return null;
                const timeState: ItemTimeState | undefined =
                  now && isToday
                    ? computeItemTimeState(
                        it.startTime,
                        stayMinutes(day.items, i),
                        day.date,
                        now,
                        timeZone,
                      )
                    : undefined;
                // 끝날 시각을 두 시간 넘게 지났으면 안 간 것으로 — 늦게라도 가는 중이면 휴무·예약 시각 경고가 그대로 필요함
                const longGone =
                  timeState === "past" && computeItemTimeState(it.startTime, (stayMinutes(day.items, i) ?? 60) + 120, day.date, now!, timeZone) === "past";
                return (
                  <Fragment key={it.id}>
                  {gapPlaces && onAssignPlace && !it.visitedAt && (
                    <GapRow
                      minutes={freeGap(day.items, i, travelMinutes(legs[i]), wallNow)}
                      from={placeById.get(day.items[i - 1]?.placeId)}
                      to={place}
                      places={gapPlaces}
                      iso={day.date.slice(0, 10)}
                      onPick={(p, km) => onAssignPlace(p.id, day.id, startAfter(day.items[i - 1], travelMinutes(km)), i)}
                    />
                  )}
                  <DayItemRow
                    item={it}
                    fitTime={fitTimeOf(place, it, i)}
                    onFitTime={onFitTime}
                    index={i}
                    legKm={legs[i]}
                    timeWarning={!past && timeWarnIds.has(it.id) && timeOrderSig !== timeOrderOk}
                    reserved={needsReservation(place.notes) && !!reservedFor(bookingEvents.map((e) => e.booking), [place.name, place.alias])}
                    closed={
                      past || it.visitedAt || longGone
                        ? undefined
                        : shutOn(place, day.date.slice(0, 10))
                        ? shutLabel(place, day.date.slice(0, 10))
                        : timeZone === "Asia/Tokyo" && museumMaybeClosed(place, day.date.slice(0, 10))
                          ? "미술관·박물관은 월요일(공휴일이면 다음 날) 휴관 많음 — 확인"
                          : (() => {
                              // 영업시간에 이 요일이 없음 ("화~일 11-21" 의 월요일) — 쉬는 날일 듯
                              if (!it.visitedAt && noHoursThatDay(place.notes, day.date.slice(0, 10))) return "이 요일엔 영업시간이 없어 — 쉬는 날일 수 있어, 확인";
                              const h = outsideHours(place.notes, it.startTime, day.date.slice(0, 10));
                              if (h) return `${it.startTime} 엔 닫혀 있어 — ${h}`;
                              const left = closesBeforeEnd(place.notes, it.startTime, it.durationMin, day.date.slice(0, 10));
                              if (left != null && !it.visitedAt) return `${left}분 뒤 닫아 — 머무는 ${it.durationMin}분보다 짧아`;
                              // 앞 일정이 안 끝났거나 이동 시간이 모자람
                              const clash = it.visitedAt ? null : scheduleClash(day.items, i, travelMinutes(legs[i]));
                              if (clash?.kind === "overlap") return `앞 일정이 ${clash.end} 에 끝나 — ${clash.minutes}분 겹쳐`;
                              if (clash) return `앞 일정 끝(${clash.end})부터 ${clash.minutes}분 — 이동에 약 ${travelMinutes(legs[i])}분`;
                              // 시각을 안 정한 오늘 일정(한 달 살기엔 대부분) — 지금 시각 기준으로 닫았는지·곧 닫는지
                              const wall = !it.startTime && !it.visitedAt && now && isToday && timeZone ? wallClockNow(timeZone, now)?.slice(11, 16) : null;
                              if (wall) {
                                const out = outsideHours(place.notes, wall, day.date.slice(0, 10));
                                // 아침에 보면 '아직 안 열었어' 가 맞는 말 (밤 12시 넘어 보는 것도 다음 영업 전)
                                const first = Math.min(...openHours(place.notes, day.date.slice(0, 10)).map((r) => r.open));
                                const [hh, mm] = wall.split(":").map(Number);
                                const early = hh * 60 + mm < first;
                                // 뒤 순서 일정(저녁 식당)은 아침부터 경고하지 않음 — 지금 갈 차례인 첫 일정만
                                if (out && early && i === day.items.findIndex((x) => !x.visitedAt))
                                  return `아직 안 열었어 — ${String(Math.floor(first / 60)).padStart(2, "0")}:${String(first % 60).padStart(2, "0")} 에 열어`;
                                if (out && !early) return `지금은 닫혀 있어 — ${out}`;
                                const m = minutesToClose(place.notes, wall, day.date.slice(0, 10));
                                if (m != null && m <= 60) return `곧 닫아 — ${m}분 남음`;
                              }
                              // 이 날 같은 이름의 식당·체험 예약이 있는데 일정 시각이 다르면 (예약 탭 기준이 맞음)
                              const at = bookedAt(place, it.startTime);
                              if (at && !it.visitedAt && it.startTime !== at)
                                return `예약은 ${at} — 일정 시각${it.startTime ? `(${it.startTime})` : ""}을 맞춰 둬`;
                              if (!it.visitedAt && needsReservation(place.notes) && !reservedFor(bookingEvents.map((e) => e.booking), [place.name, place.alias])) return "예약 필요";
                              if (!it.visitedAt && cashOnly(place.notes)) return "현금만 받는 곳 — 현금 챙기기";
                              return !it.visitedAt && irregularClosed(place.notes) ? "부정기 휴무(不定休) — 가기 전에 SNS·구글 지도 확인" : undefined;
                            })()
                    }
                    closedGuess={!shutOn(place, day.date.slice(0, 10))}
                    accent={accent}
                    place={place}
                    selected={selectedPlaceId === place.id}
                    timeState={timeState}
                    recordMode={recordMode}
                    canCheck={recordMode || past || isToday}
                    onRegisterRef={onRegisterRowRef}
                    onEdit={onEditItem}
                    onFocusMap={onFocusMap}
                    onDelete={onDeletePlace}
                    onToggleVisited={onToggleVisited}
                    onSetRating={onSetRating}
                  />
                  </Fragment>
                );
              })}
            </ul>
          )}
          {/* 한 달 여행: '고르기' 와 '장소 추가' 를 한 줄에 — Day 30개가 화면을 다 차지하지 않게 (일정 있는 날도) */}
          <div className={cn(compactRow && "flex gap-2", compactRow && day.items.length > 0 && "mt-1.5")}>
          {/* 날짜 미정으로 모아둔 장소를 이 Day 로 — 검색 없이 바로 */}
          {unassignedPlaces && unassignedPlaces.length > 0 && onAssignPlace && (
            <Menu>
              <MenuTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "pressable h-11 rounded-[var(--radius-md)] text-caption text-[var(--color-cyan)] hover:bg-[var(--color-elevated)]",
                    compactRow ? "flex-1 min-w-0 px-2 truncate border border-[var(--color-line)]" : "w-full mt-1.5",
                  )}
                >
                  {/* 아주 좁은 폰(320px)에선 반쪽 버튼에 다 안 들어가 잘렸음 */}
                  날짜 미정<span className={cn(compactRow && "max-[389px]:hidden")}>에서 고르기</span> ({unassignedPlaces.length})
                </button>
              </MenuTrigger>
              <MenuContent align="center">
                {assignItems()}
              </MenuContent>
            </Menu>
          )}
          {/* Day 마다 하단에 + 장소 추가. 빈 Day 일 땐 큼직한 placeholder, 아이템 있으면 살짝 떨어진 버튼. */}
          <button
            type="button"
            onClick={() => onAddPlace(day.id)}
            className={cn(
              "pressable w-full flex items-center justify-center gap-1.5",
              "rounded-[var(--radius-md)] border border-dashed",
              "border-[var(--color-line)] text-[var(--color-text-3)]",
              "hover:border-[var(--color-line-2)] hover:text-[var(--color-text)]",
              "hover:bg-[color-mix(in_oklab,var(--color-elevated)_60%,transparent)]",
              "transition-[border-color,background-color,color]",
              compactRow
                ? "flex-1 min-w-0 h-11 text-caption"
                : day.items.length > 0
                  ? "py-2.5 mt-1.5 text-caption"
                  : compactEmpty
                    ? "py-2.5 text-caption"
                    : "py-6 text-body-s",
            )}
            aria-label={`Day ${dayNumber} 에 장소 추가`}
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
              <path
                d="M12 5v14M5 12h14"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
            장소 추가
          </button>
          </div>
        </>
      )}
      {moveOpen && moveTo && (
        <BookingDialog
          tripId={tripId}
          open
          onOpenChange={setMoveOpen}
          mode={{ kind: "create", preset: { kind: "transport", title: moveTo, date: day.date.slice(0, 10), time: "10:00" } }}
        />
      )}
    </DropSection>
  );
}

type Place = TripDetail["places"][number];

// 일정 사이가 2시간 넘게 비고 근처(2km)에 저장해 둔 곳이 있으면 — 눌러서 그 자리에 끼워 넣기.
// 넣을 곳이 없으면 아무것도 안 보여줌 (한 달 일정에 빈 줄만 늘지 않게).
const GAP_KM = 2;
function GapRow({
  minutes,
  from,
  to,
  places,
  iso,
  onPick,
}: {
  minutes: number | null;
  from?: Place;
  to: Place;
  places: Place[];
  iso: string;
  onPick: (p: Place, kmFromPrev: number | null) => void;
}) {
  if (minutes == null || !from) return null;
  const near = places
    .filter((p) => !shutOn(p, iso))
    .map((p) => {
      const a = haversineKm(p, from);
      const b = haversineKm(p, to);
      return { p, a, km: a == null ? b : b == null ? a : Math.min(a, b) };
    })
    .filter((x): x is { p: Place; a: number | null; km: number } => x.km != null && x.km <= GAP_KM)
    .sort((x, y) => x.km - y.km)
    .slice(0, 6);
  if (near.length === 0) return null;
  return (
    <li className="list-none pl-9">
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            className="pressable tap-target inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border border-dashed border-[var(--color-line-2)] text-micro text-[var(--color-text-2)]"
          >
            <Hourglass aria-hidden className="w-3.5 h-3.5 text-[var(--color-cyan)]" />
            {gapLabel(minutes)} 비어 — 근처 저장한 곳 {near.length}
          </button>
        </MenuTrigger>
        <MenuContent align="start">
          {near.map(({ p, a, km }) => (
            <MenuItem key={p.id} onSelect={() => onPick(p, a)}>
              <span className="min-w-0 truncate">{placeLabel(p)}</span>
              <span className="ml-auto pl-2 shrink-0 text-micro text-[var(--color-text-3)] tabular-nums">{formatKm(km)}</span>
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
    </li>
  );
}

// 끌어다 놓을 자리 — dnd-kit 은 끌기 시작·이동·놓기마다 useDroppable 을 쓰는 곳을 다 다시 그림.
// 껍데기만 따로 둬서 서른 날의 속(children)은 그대로 둠.
function DropSection({ id, accent, isToday, slim, children }: { id: string; accent: string; isToday: boolean; slim: boolean; children: React.ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "rounded-[var(--radius-xl)] border transition-[background-color,border-color,box-shadow] duration-200",
        slim ? "px-3 py-1.5" : "p-3",
        isOver
          ? "border-[var(--color-cyan)]"
          : isToday
            ? "border-[color-mix(in_oklab,var(--color-cyan)_38%,var(--color-line))]"
            : "border-[var(--color-line)]",
      )}
      style={{
        background: isOver
          ? `color-mix(in oklab, ${accent} 6%, var(--color-surface))`
          : `color-mix(in oklab, ${accent} 3%, var(--color-surface))`,
        boxShadow: isOver ? "var(--shadow-glow-cyan)" : undefined,
      }}
    >
      {children}
    </section>
  );
}

// 부모(plan-view) 가 useCallback 으로 콜백 안정화하면 같은 day/플래그/now 일 때 skip.
export const DayBox = memo(DayBoxImpl);
