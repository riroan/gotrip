"use client";

// '여행 중' Today 탭. PWA 홈 아이콘으로 진입 → 5번째 탭 → 이 화면.
// - 미니지도 (현재 위치 핀 + 오늘 Day pins) sticky
// - PlanView(singleDayIdx={todayIdx}, now=...) 로 오늘 Day 1개만 렌더 + 시간 상태
// - todayIdx<0 → EmptyState (여행 전/후)
// 설계: ~/.gstack/projects/gotrip/riroan-main-design-20260426-202305.md
import { cn } from "@/lib/utils";
import { ChevronUp } from "lucide-react";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { LocalGuideCard } from "./local-guide";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { PlanView } from "./plan-view";
import { OutOfRangeView } from "./today-out-of-range";
import { CarryOver, DayDone, GarbageDay, HomeBase, LocationNotice, NearbySaved, NextUp, TaxRefundReminder,
  WrapUp, Arrival, NoStayTonight, TodayBookings, TodayRoutines, SakuraSeason,
  PollenDay, TodayLine, TodaySpend, TomorrowPreview, WeekPlan, WeekRecap } from "./today-cards";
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
          className="overflow-hidden lg:!h-[var(--plan-map-h)] lg:!opacity-100"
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
          className="lg:hidden pressable tap-target w-full h-7 flex items-center justify-center border-b border-[var(--color-line)] bg-[var(--color-app)] text-[var(--color-text-3)] hover:text-[var(--color-text-2)] transition-colors"
        >
          <ChevronUp aria-hidden className={cn("w-4 h-4 transition-transform", mapCollapsed && "rotate-180")} />
        </button>
        <div className="hidden lg:block h-[1px] bg-[var(--color-line)]" />
      </div>

      {/* 오늘 Day 의 일정 — PlanView 재사용 (singleDayIdx 로 1개만, now 로 시각 상태) */}
      <div className="px-5 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28 md:max-w-3xl md:mx-auto md:w-full">
        <LocationNotice status={geo.status} onRetry={geo.refresh} />
        {now && <NextUp trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} onRecordExpense={onRecordExpense} />}
        <DayDone trip={trip} todayIdx={todayIdx} />
        {now && <TodayLine trip={trip} todayIdx={todayIdx} now={now} />}
        {now && <WeekRecap trip={trip} todayIdx={todayIdx} now={now} />}
        {now && <WeekPlan trip={trip} todayIdx={todayIdx} now={now} onGoPlan={onGoPlan} />}
        {now && <CarryOver trip={trip} todayIdx={todayIdx} now={now} />}
        <TodayBookings trip={trip} todayIdx={todayIdx} />
        <NearbySaved trip={trip} todayIdx={todayIdx} userLocation={userLocation} />
        {now && <GarbageDay trip={trip} todayIdx={todayIdx} now={now} />}
        <TodayRoutines trip={trip} todayIdx={todayIdx} onGoChecklist={onGoChecklist} />
        <SakuraSeason trip={trip} todayIdx={todayIdx} />
        <PollenDay trip={trip} todayIdx={todayIdx} />
        <TodaySpend trip={trip} todayIdx={todayIdx} onGoExpense={onGoExpense} onRecordExpense={onRecordExpense} />
        <TaxRefundReminder trip={trip} todayIdx={todayIdx} />
        <WrapUp trip={trip} todayIdx={todayIdx} />
        <Arrival trip={trip} todayIdx={todayIdx} />
        <NoStayTonight trip={trip} todayIdx={todayIdx} onGoBooking={onGoBooking} />
        <HomeBase trip={trip} todayIdx={todayIdx} now={now} userLocation={userLocation} />
        <PlanView
          trip={trip}
          todayIdx={todayIdx}
          selectedPlaceId={selectedPlaceId}
          onFocusMap={onFocusMap}
          singleDayIdx={todayIdx}
          now={now}
          recordMode
        />
        <TomorrowPreview trip={trip} todayIdx={todayIdx} onGoPlan={onGoPlan} />
        {/* 회화·환율·긴급 번호 — 헤더 버튼으로도 열리니 Today 에선 일정 아래 */}
        <LocalGuideCard timezone={trip.timezone} className="mt-4" dayIdx={todayIdx} months={[...new Set(trip.days.map((d) => Number(d.date.slice(5, 7))))]} />
      </div>
    </div>
  );
}
