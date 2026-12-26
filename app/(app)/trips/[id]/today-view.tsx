"use client";

// '여행 중' Today 탭. PWA 홈 아이콘으로 진입 → 5번째 탭 → 이 화면.
// - 미니지도 (현재 위치 핀 + 오늘 Day pins) sticky
// - PlanView(singleDayIdx={todayIdx}, now=...) 로 오늘 Day 1개만 렌더 + 시간 상태
// - todayIdx<0 → EmptyState (여행 전/후)
// 설계: ~/.gstack/projects/gotrip/riroan-main-design-20260426-202305.md
import { NewYearCard } from "./new-year-card";
import { FestivalLine } from "./festival-card";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { bookingEventsOn, bookingSoon, tripHour, wallClockNow } from "@/lib/booking-time";
import { headingOut, isDomesticRoute } from "@/lib/airports";
import { climateCityOn } from "@/lib/climate";
import { garbageCity } from "@/lib/garbage";
import { AirportAccess } from "./airport-access";
import { LocalGuideCard } from "./local-guide";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { PlanView } from "./plan-view";
import { OutOfRangeView } from "./today-out-of-range";
import { CarryOver, DayDone, GarbageDay, HomeBase, LocationNotice, NearbySaved, NextUp, TaxRefundReminder,
  WrapUp, Arrival, NoStayTonight, CancelDue, TodayBookings, ReservationDue, TodayRoutines, SakuraSeason,
  PollenDay, TodaySpend, EmptyDaySuggest, TomorrowPreview, WeekPlan, WeekRecap } from "./today-cards";
import { PickNow } from "./pick-now";
import { NotYetCard } from "./not-yet-card";
import { RememberHere, SpotCards } from "./remember-spot";
import { LazyMapView } from "./map-view-lazy";
import { useGeolocation } from "@/lib/hooks/use-geolocation";
import { type TripDetail } from "@/lib/hooks/use-trip-data";

type Props = {
  trip: TripDetail;
  todayIdx: number;
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
  onFocusMap: (placeId: number) => void;
  onExpandFullMap: () => void;
  onGoPlan?: () => void;
  onGoExpense?: () => void;
  onGoChecklist?: () => void;
  onGoBooking?: () => void;
  onRecordExpense?: (memo: string, category: string, dayIdx?: number) => void;
};

export function TodayView({
  trip,
  todayIdx,
  selectedPlaceId,
  onSelectPlace,
  onFocusMap,
  onExpandFullMap,
  onGoPlan,
  onGoExpense,
  onGoChecklist,
  onGoBooking,
  onRecordExpense,
}: Props) {
  // 매분 now 갱신 — past/now/upcoming 경계가 시간 흐름에 따라 바뀌도록.
  // 현재 시각 — 분 단위 갱신. 서버 렌더에선 null: 서버(UTC)와 폰(현지)의 "지금"·시간대가 달라
  // 지금/다음·지난 일정 표시가 hydration 불일치를 일으켰음 → 시간 의존 UI 는 클라이언트에서만.
  const now = useNowMinute();

  const geo = useGeolocation(true);
  const userLocation =
    geo.status === "ok" && geo.position
      ? { lat: geo.position.lat, lng: geo.position.lng }
      : null;
  const [mapCollapsedRaw, setMapCollapsed] = useLocalStorageString("gotrip:today-map-collapsed");
  const mapCollapsed = mapCollapsedRaw === "1";

  if (todayIdx < 0) {
    return (
      <OutOfRangeView
        trip={trip}
        onGoPlan={onGoPlan}
        onGoChecklist={onGoChecklist}
        onGoBooking={onGoBooking}
        onGoExpense={onGoExpense}
      />
    );
  }

  const hour = now ? tripHour(trip.timezone, now) : 12;
  const night = hour < 4 ? "late" : hour >= 21 ? "evening" : null;
  // 첫날 아직 내리기 전 — 숙소 길찾기·쓰레기·'지금 어디 갈까'는 도착하고 나서 (공항 가기 전 일정을 시각까지 적어 뒀으면 그건 그대로)
  const date = trip.days[todayIdx].date.slice(0, 10);
  const wall = now && wallClockNow(trip.timezone, now)?.slice(11);
  const lands = todayIdx === 0 ? bookingEventsOn(trip.bookings, date).filter((e) => e.booking.kind === "flight" && e.label === "도착").at(-1)?.time : undefined;
  const flying = !!wall && !!lands && wall < lands;
  const homePlan = flying && trip.days[0].items.some((it) => !it.visitedAt && it.startTime && it.startTime < lands);
  // 시각이 정해진 예약이 한 시간 반 안이면 '다음 일정' 보다 위 — 그 전에 갈 시각 적은 일정이 남아 있으면 그대로
  const booked = wall && bookingSoon(bookingEventsOn(trip.bookings, date), wall, trip.days[todayIdx].items);
  const bookings = <TodayBookings trip={trip} todayIdx={todayIdx} />;
  // 돌아가는 날 공항으로 나설 때 — 남은 건 예약·공항 길·면세 환급뿐
  const lastDay = trip.days.length - 1;
  const departs = (iso: string) => bookingEventsOn(trip.bookings, iso).filter((e) => e.booking.kind === "flight" && e.label === "출발").at(-1);
  // 자정 넘어 뜨는 비행기(01:00)는 전날 밤에 나섬
  const eveOut = todayIdx > 0 && todayIdx === lastDay - 1;
  const lastFlight = todayIdx > 0 && (eveOut || todayIdx === lastDay) ? departs(trip.days[lastDay].date.slice(0, 10)) : undefined;
  const leaving = !!wall && !!lastFlight && headingOut(lastFlight.time, isDomesticRoute(`${lastFlight.booking.title} ${lastFlight.booking.location ?? ""}`), wall, eveOut);
  const homeBase = !flying && !leaving && <HomeBase trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} />;

  const eve = trip.days[todayIdx].date.slice(5, 10) === "12-31";
  const newYear = <NewYearCard trip={trip} today={trip.days[todayIdx].date.slice(0, 10)} className="mb-4" />;

  return (
    // 넓은 화면(1024px+)은 Plan 탭처럼 지도(왼쪽 고정) + 오늘 카드·일정(오른쪽) 2단
    <div className="flex-1 flex flex-col lg:grid lg:grid-cols-2 lg:items-start">
      {/* 상단 sticky 미니지도 — 글로벌 헤더 바로 아래. top 은 헤더 실 높이와 같은 식
          (위 패딩 max(env, 0.75rem) + 버튼 32px + 아래 패딩 0.75rem). 예전 md:top-11(44px) 은
          태블릿·데스크탑에서 지도 위 13px 가 헤더 뒤에 가려졌음. */}
      <div
        className="sticky top-[calc(var(--header-h)+var(--tabbar-h))] lg:border-r lg:border-[var(--color-line)] z-[9] bg-[var(--color-app)]"
        // Dynamic Island 가 라이브 액티비티로 길어질 때 env top 점프 완화.
        style={{ transition: "top var(--duration-standard) var(--ease-out)" }}
      >
        {/* 폰 28%(최대 220px) / 데스크탑 45%(최대 440px) — globals.css --map-strip-h */}
        <div
          className={cn("peer overflow-hidden lg:!h-[var(--plan-map-h)] lg:!opacity-100", !mapCollapsed && "max-lg:has-[[data-map-down]]:!h-9")}
          style={{
            height: mapCollapsed ? 0 : "var(--map-strip-h)",
            opacity: mapCollapsed ? 0 : 1,
            transition: "height 220ms var(--ease-out), opacity 160ms var(--ease-out)",
          }}
        >
          <LazyMapView
            trip={trip}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={onSelectPlace}
            onBackToPlan={onSelectPlace}
            compact
            onExpandFull={onExpandFullMap}
            dayIdx={todayIdx}
            onDayIdxChange={() => {
              /* Today 탭에서는 day idx 고정 (오늘만) */
            }}
            hideDayTabs
            userLocation={userLocation}
          />
        </div>
        {/* 접기/펼치기 — 카드·일정을 더 넓게 보고 싶을 때 (Plan 탭과 같은 손잡이, 이 기기에 기억) */}
        <button
          type="button"
          onClick={() => setMapCollapsed(mapCollapsed ? "0" : "1")}
          aria-label={mapCollapsed ? "지도 펼치기" : "지도 접기"}
          aria-expanded={!mapCollapsed}
          className={cn(
            "lg:hidden pressable tap-target w-full h-7 flex items-center justify-center border-b border-[var(--color-line)] bg-[var(--color-app)] text-[var(--color-text-3)] hover:text-[var(--color-text-2)] transition-colors",
            !mapCollapsed && "peer-has-[[data-map-down]]:hidden [[data-offline]_&]:hidden",
          )}
        >
          <ChevronUp aria-hidden className={cn("w-4 h-4 transition-transform", mapCollapsed && "rotate-180")} />
        </button>
        <div className="hidden lg:block h-[1px] bg-[var(--color-line)]" />
      </div>

      {/* 오늘 Day 의 일정 — PlanView 재사용 (singleDayIdx 로 1개만, now 로 시각 상태) */}
      <div className="px-5 pt-5 pb-[calc(120px+env(safe-area-inset-bottom))] md:pb-28 md:max-w-3xl md:mx-auto md:w-full">
        {/* 순서: 지금 할 일(다음 일정·오늘 예약·이동) → 오늘 일정 → 오늘 안에 챙길 것 → 내일.
            예전엔 상황 카드가 최대 19개 일정 위에 쌓여 정작 오늘 일정이 몇 화면 아래로 밀렸음. */}
        <LocationNotice status={geo.status} onRetry={geo.refresh} />
        {/* 자정부터 4시까지는 돌아가는 길이 먼저, 밤 9시부터는 다음 일정 바로 아래 */}
        {night === "late" && homeBase}
        {booked && bookings}
        {now && (!flying || homePlan) && <NextUp trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} locating={geo.status === "pending"} onRecordExpense={onRecordExpense} />}
        {night === "evening" && homeBase}
        {now && <SpotCards trip={trip} now={now} userLocation={userLocation} />}
        <DayDone trip={trip} todayIdx={todayIdx} />
        {/* 섣달그믐엔 밤 전철이 평소와 달라 위로 */}
        {eve && newYear}
        {!booked && bookings}
        {todayIdx === 0 && <AirportAccess trip={trip} open className="mb-4" />}
        {todayIdx > 0 && todayIdx >= trip.days.length - 2 && <AirportAccess trip={trip} out className="mb-4" />}
        {todayIdx === trip.days.length - 1 && <TaxRefundReminder trip={trip} todayIdx={todayIdx} />}
        <Arrival trip={trip} todayIdx={todayIdx} />
        <NoStayTonight trip={trip} todayIdx={todayIdx} onGoBooking={onGoBooking} />
        {now && <CarryOver trip={trip} todayIdx={todayIdx} now={now} />}
        {now && !flying && <GarbageDay trip={trip} todayIdx={todayIdx} now={now} />}
        <TodayRoutines trip={trip} todayIdx={todayIdx} onGoChecklist={onGoChecklist} />
        <PlanView
          trip={trip}
          todayIdx={todayIdx}
          selectedPlaceId={selectedPlaceId}
          onFocusMap={onFocusMap}
          singleDayIdx={todayIdx}
          now={now}
          recordMode
        />
        {/* 빈 오늘(한 달 살기엔 흔함) — 날씨에 맞는 날짜 미정 장소 하나를 한 번에 넣기 */}
        {now && <EmptyDaySuggest trip={trip} dayIdx={todayIdx} word="오늘" now={now} className="mt-2 mb-1 px-1" />}
        {now && !flying && !leaving && <PickNow trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} />}
        {!night && homeBase}
        <TodaySpend trip={trip} todayIdx={todayIdx} onGoExpense={onGoExpense} onRecordExpense={onRecordExpense} />
        {!leaving && <RememberHere trip={trip} />}
        {/* 떠나기 전날은 짐 쌀 때 보게 */}
        {todayIdx < trip.days.length - 1 && <TaxRefundReminder trip={trip} todayIdx={todayIdx} />}
        <WrapUp trip={trip} todayIdx={todayIdx} onGoChecklist={onGoChecklist} />
        {!eve && newYear}
        {now && <ReservationDue trip={trip} todayIdx={todayIdx} now={now} />}
        <CancelDue trip={trip} withinDays={7} onGoBooking={onGoBooking} />
        <FestivalLine trip={trip} iso={trip.days[todayIdx].date.slice(0, 10)} className="mt-4 text-caption" />
        <TomorrowPreview trip={trip} todayIdx={todayIdx} onGoPlan={onGoPlan} />
        <NotYetCard trip={trip} todayIdx={todayIdx} />
        {/* 급하지 않은 참고 카드 — 접어 두고 펼쳐서 보기 */}
        <MoreCards>
          {now && <WeekRecap trip={trip} todayIdx={todayIdx} now={now} />}
          {now && <WeekPlan trip={trip} todayIdx={todayIdx} now={now} onGoPlan={onGoPlan} />}
          {now && <NearbySaved trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} />}
          <SakuraSeason trip={trip} todayIdx={todayIdx} />
          <PollenDay trip={trip} todayIdx={todayIdx} />
        </MoreCards>
        {/* 회화·환율·긴급 번호 — 헤더 버튼으로도 열리니 Today 에선 일정 아래 */}
        <LocalGuideCard timezone={trip.timezone} city={climateCityOn(trip, trip.days[todayIdx]?.date.slice(0, 10))} notes={trip.notes} trash={garbageCity(trip, trip.days[todayIdx]?.date.slice(0, 10))} className="mt-4" dayIdx={todayIdx} date={trip.days[todayIdx]?.date.slice(0, 10)} last={todayIdx === trip.days.length - 1} months={[...new Set(trip.days.map((d) => Number(d.date.slice(5, 7))))]} />
      </div>
    </div>
  );
}

// 참고 카드 묶음 — 보여 줄 카드가 없으면 통째로 숨김. 카드는 접힌 상태에서도 그려 둬서 개수를 셈.
function MoreCards({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const count = () => setN(el.childElementCount);
    count();
    const mo = new MutationObserver(count);
    mo.observe(el, { childList: true });
    return () => mo.disconnect();
  }, []);
  return (
    <details className={cn("group mt-4", n === 0 && "hidden")}>
      <summary className="pressable tap-target tap-text list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-3)] hover:text-[var(--color-text-2)]">
        <ChevronUp aria-hidden className="w-3.5 h-3.5 rotate-90 transition-transform group-open:rotate-180" />
        참고할 것 {n}개 더 보기
      </summary>
      <div ref={ref} className="mt-3">
        {children}
      </div>
    </details>
  );
}
