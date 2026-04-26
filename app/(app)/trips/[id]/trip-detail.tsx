"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { APIProvider } from "@vis.gl/react-google-maps";
import { useTripData, type TripDetail } from "@/lib/hooks/use-trip-data";
import { PlanView } from "./plan-view";
import { BookingTab } from "./booking-tab";
import { ChecklistTab } from "./checklist-tab";
import { TodayView } from "./today-view";
import { TripTabBar, type TripTabValue } from "./trip-tab-bar";
import { MapFullscreenDialog } from "./map-fullscreen";
import { IconButton } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

// 미니지도용 dynamic import — Plan 탭 sticky strip 에서만 사용. 전체 지도는
// MapFullscreenDialog 가 별도로 dynamic import.
const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[200px] bg-[var(--color-surface)] border-y border-[var(--color-line)] flex items-center justify-center text-[var(--text-caption)] text-[var(--color-text-3)]">
      지도 로딩 중…
    </div>
  ),
});

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// 오늘이 어느 Day 인지 계산 (Trip.timezone 기준).
// Day.date 는 UTC 자정으로 저장된 해당 날짜. 현지 기준의 "오늘"을
// 같은 UTC 자정 문자열로 변환해서 매칭.
function todayDayIndex(days: TripDetail["days"], timezone: string): number {
  try {
    const now = new Date();
    // Intl 로 현지 YYYY-MM-DD 추출
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const localISO = fmt.format(now);
    for (let i = 0; i < days.length; i += 1) {
      const dayISO = days[i].date.slice(0, 10);
      if (dayISO === localISO) return i;
    }
    return -1;
  } catch {
    return -1;
  }
}

type Props = {
  initial: TripDetail;
  flash?: "created" | "updated" | null;
};

export function TripDetailClient({ initial, flash }: Props) {
  const { data: trip } = useTripData(initial.id, initial);
  const [tab, setTab] = useState<TripTabValue>("plan");
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(null);
  // Plan 탭 상단의 작은 지도 strip 접기/펼치기. 기본 펼침.
  const [planMapCollapsed, setPlanMapCollapsed] = useState(false);
  // Plan 스크롤 → strip 지도 동기화용 활성 Day.
  const [activeDayIdx, setActiveDayIdx] = useState<number | "all">(0);
  // 전체 지도 Dialog (Map 탭 대체). Plan/Today 의 expand 버튼,
  // DayItemRow "지도에서 보기" 메뉴가 모두 이 Dialog 를 띄움.
  const [mapDialogOpen, setMapDialogOpen] = useState(false);
  const { show } = useToast();
  const effective = trip ?? initial;

  // 생성/수정 직후 한 번만 토스트
  useEffect(() => {
    if (flash === "created") {
      show({
        variant: "success",
        title: "여행이 만들어졌어",
        description: "Day 마다 + 장소 추가 로 일정을 채워봐.",
      });
    } else if (flash === "updated") {
      show({
        variant: "success",
        title: "여행 정보 저장됨",
      });
    }
    // flash 는 URL 에서 온 값이라 재실행 없음
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flash]);

  const totalPlaces = effective.places.length;
  const todayIdx = todayDayIndex(effective.days, effective.timezone);
  // Google Maps API key. APIProvider 는 페이지에 단 하나만 — 탭 전환으로
  // 인스턴스가 unmount/remount 되면 google.maps.importLibrary 가 깨짐
  // ("google.maps.Map is not a constructor"). 그래서 여기 한 곳에서만 mount.
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const content = (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-4 pb-4 border-b border-[var(--color-line)]">
        <div className="flex items-center gap-2 mb-3">
          <Link href="/" className="-ml-2">
            <IconButton label="뒤로" size="md">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
                <path
                  d="M15 18l-6-6 6-6"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </IconButton>
          </Link>

          <div className="flex-1 min-w-0">
            <h1 className="text-[var(--text-title)] font-bold tracking-tight truncate">
              {effective.title}
            </h1>
            <p className="text-[var(--text-micro)] text-[var(--color-text-3)] font-mono mt-0.5">
              {dayMarker(effective.startDate)} – {dayMarker(effective.endDate)} ·{" "}
              {effective.timezone.replace("Asia/", "")}
            </p>
          </div>

          <Link href={`/trips/${effective.id}/edit`}>
            <IconButton label="편집" size="md">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
                <path
                  d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </IconButton>
          </Link>
        </div>

        {/* stats — 한 줄 가로 스크롤. 좁은 폭에서 칩이 잘려도 가로 스크롤로 노출. */}
        <div className="-mx-1 px-1 flex items-center gap-2 overflow-x-auto text-[var(--text-micro)] font-mono tracking-wider uppercase text-[var(--color-text-3)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Stat>
            <b className="text-[var(--color-text)] font-semibold">{effective.days.length}</b>{" "}
            days
          </Stat>
          <Stat>
            <b className="text-[var(--color-text)] font-semibold">{totalPlaces}</b>{" "}
            places
          </Stat>
          {todayIdx >= 0 && (
            <Stat tone="live">
              TODAY · D{todayIdx + 1}
            </Stat>
          )}
        </div>
      </div>

      {/* 탭 바 — 데스크탑 top underline / 모바일 bottom nav. responsive Tailwind 분기. */}
      <TripTabBar value={tab} onChange={setTab} />

      <div className="flex-1 flex flex-col">
        {tab === "plan" && (
          <>
            {/* 스티키 지도 strip + 토글. 글로벌 header(sticky top-0, pt-safe + py-3 + 44px content) 아래 정렬.
                top 을 env(safe-area-inset-top) + 2.75rem 으로 고정 — 모바일 (notch 환경) 과
                데스크탑 (env=0) 모두에서 header 직하단에 붙음. 기존 mobile top-0 은 header 뒤에
                지도 상단이 가려지는 버그가 있었음.
                z-[20] + isolation:isolate: SwipeRow children 의 stacking-context 들이 sticky 위로
                침범하지 않도록.
                willChange:"transform": iOS Safari 가 sticky 도 GPU 합성 레이어로 승격하도록 —
                SwipeRow action 패널(absolute + overflow-hidden + inherited border-radius)이
                자체 GPU 레이어로 올라가서 sticky(CPU) 위에 그려지던 버그 방어. 같은 레이어 종류면
                z-index 가 정상 적용. transform 자체는 sticky 동작을 깨므로 willChange 만 사용. */}
            <div
              className="sticky z-[20] bg-[var(--color-app)]"
              style={{
                top: "calc(env(safe-area-inset-top) + 2.75rem)",
                isolation: "isolate",
                willChange: "transform",
              }}
            >
              <div
                className="overflow-hidden transition-[height] duration-200"
                style={{ height: planMapCollapsed ? 0 : 220 }}
              >
                <MapView
                  trip={effective}
                  selectedPlaceId={selectedPlaceId}
                  onSelectPlace={setSelectedPlaceId}
                  onBackToPlan={setSelectedPlaceId}
                  compact
                  onExpandFull={() => setMapDialogOpen(true)}
                  dayIdx={activeDayIdx}
                  onDayIdxChange={setActiveDayIdx}
                />
              </div>
              {/* 접기/펼치기 토글 — 화살표만, 배경 없음. 행 전체가 터치 영역. */}
              <button
                type="button"
                onClick={() => setPlanMapCollapsed((c) => !c)}
                aria-label={planMapCollapsed ? "지도 펼치기" : "지도 접기"}
                aria-expanded={!planMapCollapsed}
                className="pressable w-full h-6 flex items-center justify-center border-b border-[var(--color-line)] bg-[var(--color-app)] text-[var(--color-text-3)] hover:text-[var(--color-text-2)] transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-4 h-4 transition-transform"
                  style={{
                    transform: planMapCollapsed ? "rotate(180deg)" : undefined,
                  }}
                  aria-hidden
                >
                  <path
                    d="M6 15l6-6 6 6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
            <div className="px-5 pt-5 pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-28">
              <PlanView
                trip={effective}
                todayIdx={todayIdx}
                selectedPlaceId={selectedPlaceId}
                onFocusMap={(placeId) => {
                  setSelectedPlaceId(placeId);
                  setMapDialogOpen(true);
                }}
                onActiveDayChange={(idx) => setActiveDayIdx(idx)}
              />
            </div>
          </>
        )}
        {tab === "today" && (
          <TodayView
            trip={effective}
            todayIdx={todayIdx}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={setSelectedPlaceId}
            onFocusMap={(placeId) => {
              setSelectedPlaceId(placeId);
              setMapDialogOpen(true);
            }}
            onExpandFullMap={() => setMapDialogOpen(true)}
          />
        )}
        {tab === "booking" && (
          <BookingTab tripId={effective.id} bookings={effective.bookings} />
        )}
        {tab === "checklist" && (
          <ChecklistTab tripId={effective.id} items={effective.checklists} />
        )}
      </div>

      {/* 전체 지도 Dialog — Map 탭 대체. mapDialogOpen 으로 통제. */}
      <MapFullscreenDialog
        open={mapDialogOpen}
        onOpenChange={setMapDialogOpen}
        trip={effective}
        selectedPlaceId={selectedPlaceId}
        onSelectPlace={setSelectedPlaceId}
      />
    </div>
  );

  if (!mapsApiKey) return content;
  return (
    <APIProvider apiKey={mapsApiKey} language="ko" region="KR">
      {content}
    </APIProvider>
  );
}

function Stat({
  children,
  tone,
  className,
}: {
  children: React.ReactNode;
  tone?: "live";
  className?: string;
}) {
  const style =
    tone === "live"
      ? {
          background:
            "color-mix(in oklab, var(--color-cyan) 18%, transparent)",
          color: "var(--color-cyan)",
        }
      : {
          background: "var(--color-elevated)",
          // 헤더 배경과 같은 surface 이면 칩끼리 한 덩어리로 보여 — elevated + 보더 로 분리.
          boxShadow: "inset 0 0 0 1px var(--color-line)",
        };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] whitespace-nowrap shrink-0",
        className,
      )}
      style={style}
    >
      {children}
    </span>
  );
}
