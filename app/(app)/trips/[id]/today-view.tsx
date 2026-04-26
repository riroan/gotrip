"use client";

// '여행 중' Today 탭. PWA 홈 아이콘으로 진입 → 5번째 탭 → 이 화면.
// - 미니지도 (현재 위치 핀 + 오늘 Day pins) sticky
// - PlanView(singleDayIdx={todayIdx}, now=...) 로 오늘 Day 1개만 렌더 + 시간 상태
// - todayIdx<0 → EmptyState (여행 전/후)
// 설계: ~/.gstack/projects/gotrip/riroan-main-design-20260426-202305.md
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { PlanView } from "./plan-view";
import { EmptyState } from "@/components/ui";
import { useGeolocation } from "@/lib/hooks/use-geolocation";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[200px] bg-[var(--color-surface)] border-y border-[var(--color-line)] flex items-center justify-center text-[var(--text-caption)] text-[var(--color-text-3)]">
      지도 로딩 중…
    </div>
  ),
});

type Props = {
  trip: TripDetail;
  todayIdx: number;
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
  onFocusMap: (placeId: number) => void;
  onExpandFullMap: () => void;
};

// 오늘이 trip 기간 밖일 때 표시할 메시지.
function describeOutOfRange(trip: TripDetail): { title: string; description: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(trip.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(trip.endDate);
  end.setHours(0, 0, 0, 0);
  if (today < start) {
    const days = Math.round((start.getTime() - today.getTime()) / 86_400_000);
    return {
      title: `여행 시작까지 ${days}일`,
      description: "출발일이 되면 자동으로 오늘 일정이 펼쳐져.",
    };
  }
  if (today > end) {
    return {
      title: "여행 끝났어",
      description: "Plan 탭에서 다녀온 일정 다시 볼 수 있어.",
    };
  }
  // 일치 안 하는 케이스 (timezone 경계 등) — 일반 안내
  return {
    title: "오늘은 일정 없어",
    description: "Plan 탭에서 전체 일정 확인.",
  };
}

export function TodayView({
  trip,
  todayIdx,
  selectedPlaceId,
  onSelectPlace,
  onFocusMap,
  onExpandFullMap,
}: Props) {
  // 매분 now 갱신 — past/now/upcoming 경계가 시간 흐름에 따라 바뀌도록.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const geo = useGeolocation(true);
  const userLocation =
    geo.status === "ok" && geo.position
      ? { lat: geo.position.lat, lng: geo.position.lng }
      : null;

  if (todayIdx < 0) {
    const { title, description } = describeOutOfRange(trip);
    return <EmptyState title={title} description={description} />;
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* 상단 sticky 미니지도. 데스크탑 탭바 아래(44), 모바일 top:0 (top tab 없음, bottom nav 사용). */}
      <div className="sticky top-0 md:top-11 z-[9] bg-[var(--color-app)]">
        <div className="overflow-hidden" style={{ height: 220 }}>
          <MapView
            trip={trip}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={onSelectPlace}
            onBackToPlan={onSelectPlace}
            compact
            onExpandFull={onExpandFullMap}
            dayIdx={todayIdx}
            onDayIdxChange={() => {
              /* Today 탭에서는 day idx 고정 (오늘만) — chip 클릭 무시 */
            }}
            userLocation={userLocation}
          />
        </div>
        <div className="h-[1px] bg-[var(--color-line)]" />
      </div>

      {/* 오늘 Day 의 일정 — PlanView 재사용 (singleDayIdx 로 1개만, now 로 시각 상태) */}
      <div className="px-5 pt-5 pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-28">
        <PlanView
          trip={trip}
          todayIdx={todayIdx}
          selectedPlaceId={selectedPlaceId}
          onFocusMap={onFocusMap}
          singleDayIdx={todayIdx}
          now={now}
        />
      </div>
    </div>
  );
}
