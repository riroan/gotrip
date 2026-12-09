"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { APIProvider } from "@vis.gl/react-google-maps";
import { useTripData, type TripDetail } from "@/lib/hooks/use-trip-data";
import { PlanView } from "./plan-view";
import { BookingTab } from "./booking-tab";
import { ChecklistTab } from "./checklist-tab";
import { ExpenseTab } from "./expense-tab";
import { TripNotes } from "./trip-notes";
import { TodayView } from "./today-view";
import { TripTabBar, type TripTabValue } from "./trip-tab-bar";
import { MapFullscreenDialog } from "./map-fullscreen";
import { LazyMapView } from "./map-view-lazy";
import { LocalClock } from "./local-clock";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { tripToText } from "@/lib/trip-share";
import { IconButton } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { formatDayMarker, todayDayIndex, timezoneCity } from "@/lib/trip-helpers";

type Props = {
  initial: TripDetail;
  flash?: "created" | "updated" | null;
  initialTab?: TripTabValue;
};

export function TripDetailClient({ initial, flash, initialTab = "plan" }: Props) {
  const { data: trip } = useTripData(initial.id, initial);
  const [tab, setTabState] = useState<TripTabValue>(initialTab);
  const tabRef = useRef(tab);
  // 탭을 URL(?tab=) 에 기록 — iOS 가 백그라운드 앱을 종료했다 다시 열어도 보던 탭 유지.
  // replaceState 는 Next app router 가 지원(서버 왕복 없음). 생성/수정 flash 파라미터는
  // 함께 제거해 새로고침 시 토스트가 다시 뜨지 않게.
  const setTab = useCallback((next: TripTabValue) => {
    // 지금 탭을 다시 누르면 맨 위로 (iOS 탭바 관례)
    if (next === tabRef.current) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    tabRef.current = next;
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.searchParams.delete("created");
    url.searchParams.delete("updated");
    window.history.replaceState(null, "", url);
  }, []);
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(null);
  // Plan 탭 상단의 작은 지도 strip 접기/펼치기. 기본 펼침. 사용자 토글로만 변경 —
  // 이전엔 스크롤 240px 초과시 자동 collapse 였으나, 사용자가 "지도가 사라졌다 / 전체화면 진입
  // 경로가 없어졌다" 고 인지하던 회귀 (collapse 시 expand icon 까지 같이 가려짐). 통제권 회수.
  const [planMapCollapsed, setPlanMapCollapsed] = useState(false);
  // Plan 스크롤 → strip 지도 동기화용 활성 Day.
  const [activeDayIdx, setActiveDayIdx] = useState<number | "all">(0);
  // 전체 지도 Dialog (Map 탭 대체). Plan/Today 의 expand 버튼,
  // DayItemRow "지도에서 보기" 메뉴가 모두 이 Dialog 를 띄움.
  const [mapDialogOpen, setMapDialogOpen] = useState(false);
  const { show } = useToast();
  // 예전 방식(localTime=false) 예약은 기기 시간대로 표시돼 서버(UTC)가 시각을 알 수 없음 →
  // hydration 불일치 방지로 클라이언트가 붙은 뒤에만 포함 (한 프레임 뒤 나타남).
  const hydrated = useHydrated();
  const loaded = trip ?? initial;
  const effective = hydrated
    ? loaded
    : { ...loaded, bookings: loaded.bookings.filter((b) => b.localTime) };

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
              {formatDayMarker(effective.startDate)} – {formatDayMarker(effective.endDate)} ·{" "}
              {timezoneCity(effective.timezone)}
            </p>
          </div>

          {/* PDF 내보내기 — 여행 기록 v2 Stage 4. UI 일단 숨김 (사용자 결정).
              backend (/api/trips/[id]/pdf, lib/pdf/trip-export.tsx, NotoSansKR 폰트) 그대로 살아있음.
              직접 URL 로는 여전히 다운로드 가능. 다시 노출하려면 아래 block uncomment.
          <a
            href={`/api/trips/${effective.id}/pdf`}
            download
            aria-label="PDF 내보내기"
            className="tap-target inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-[var(--radius-pill)] border border-[var(--color-line)] text-[var(--text-micro)] font-mono font-bold tracking-wider uppercase text-[var(--color-text-2)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)] transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5" aria-hidden>
              <path
                d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            PDF
          </a>
          */}

          {/* 일정 텍스트 공유 — iOS 공유 시트(카카오톡 등). 미지원 브라우저는 클립보드 복사. */}
          <IconButton
            label="일정 공유"
            size="md"
            onClick={async () => {
              const text = tripToText(effective);
              if (navigator.share) {
                try {
                  await navigator.share({ title: effective.title, text });
                } catch {
                  /* 사용자가 공유 시트를 닫음 */
                }
                return;
              }
              try {
                await navigator.clipboard.writeText(text);
                show({ variant: "success", title: "일정을 복사했어", description: "메신저에 붙여넣기" });
              } catch {
                show({ variant: "error", title: "복사 실패" });
              }
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
              <path
                d="M12 3v12M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </IconButton>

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
          <LocalClock
            timeZone={effective.timezone}
            render={(label) => <Stat className="normal-case">{label}</Stat>}
          />
        </div>
        <TripNotes tripId={effective.id} notes={effective.notes} />
      </div>

      {/* 탭 바 — 데스크탑 top underline / 모바일 bottom nav. responsive Tailwind 분기. */}
      <TripTabBar value={tab} onChange={setTab} />

      <div className="flex-1 flex flex-col">
        {tab === "plan" && (
          <>
            {/* 스티키 지도 strip + 토글. 글로벌 header(sticky top-0, pt-safe + py-3 + 56px content) 아래 정렬.
                top 을 env(safe-area-inset-top) + 3.5rem 으로 고정 — 모바일 (notch 환경) 과
                데스크탑 (env=0) 모두에서 header 직하단에 붙음. 기존 mobile top-0 은 header 뒤에
                지도 상단이 가려지는 버그가 있었음.
                3.5rem (56px) = py-3 (12+12) + IconButton h-8 (32). iPhone 16 Pro 의 Dynamic Island
                (safe-top ~59px) 환경에서 헤더 실제 높이와 정확히 일치 → 미니지도 상단이 헤더 뒤에
                안 들어감.
                z-[20] + isolation:isolate: SwipeRow children 의 stacking-context 들이 sticky 위로
                침범하지 않도록.
                willChange:"transform": iOS Safari 가 sticky 도 GPU 합성 레이어로 승격하도록 —
                SwipeRow action 패널(absolute + overflow-hidden + inherited border-radius)이
                자체 GPU 레이어로 올라가서 sticky(CPU) 위에 그려지던 버그 방어. 같은 레이어 종류면
                z-index 가 정상 적용. transform 자체는 sticky 동작을 깨므로 willChange 만 사용. */}
            <div
              className="sticky z-[20] bg-[var(--color-app)]"
              style={{
                // 헤더 실 높이 = paddingTop(max(env, 12px)) + IconButton(32px) + paddingBottom(12px)
                //   - 노치 없는 환경(env=0): 12+32+12 = 56px
                //   - iPhone 16 Pro(env~59px): 59+32+12 = 103px
                // 이전엔 calc(env + 56) 으로 두 환경 다 잘못 — 노치 환경에서 12px sliver gap.
                // max() 로 두 케이스 다 헤더 실 높이와 정확히 정렬.
                // transition: top — Dynamic Island 가 라이브 액티비티/통화로 길어질 때
                // env(safe-area-inset-top) 이 동적으로 바뀌면 sticky 가 점프. 0.2s 트랜지션으로 완화.
                top: "max(56px, calc(env(safe-area-inset-top) + 2.75rem))",
                transition: "top 0.2s var(--ease-out)",
                isolation: "isolate",
                willChange: "transform",
              }}
            >
              <div
                className="overflow-hidden"
                // height + opacity 동시 트랜지션으로 collapse 가 더 부드럽게 보임.
                // height 만 transition 시 220→0 사이 빈 공간이 잠깐 깜빡거림.
                // ease-out 으로 마지막에 settle — 사용자 의도 반영된 느낌.
                style={{
                  // 작은 폰에선 화면 높이의 28% (최대 220px)
                  height: planMapCollapsed ? 0 : "min(220px, 28dvh)",
                  opacity: planMapCollapsed ? 0 : 1,
                  transition:
                    "height 220ms var(--ease-out), opacity 160ms var(--ease-out)",
                }}
              >
                <LazyMapView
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
              {/* 접기/펼치기 토글 — 화살표만, 배경 없음. 행 전체가 터치 영역.
                  h-7 (28px) + tap-target 으로 hit area 40px 확보 — 자주 누르는 영역이라 24px 은 부족. */}
              <button
                type="button"
                onClick={() => setPlanMapCollapsed((c) => !c)}
                aria-label={planMapCollapsed ? "지도 펼치기" : "지도 접기"}
                aria-expanded={!planMapCollapsed}
                className="pressable tap-target w-full h-7 flex items-center justify-center border-b border-[var(--color-line)] bg-[var(--color-app)] text-[var(--color-text-3)] hover:text-[var(--color-text-2)] transition-colors"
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
            <div className="px-5 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28">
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
            onGoPlan={() => setTab("plan")}
            onGoExpense={() => setTab("expense")}
            onGoChecklist={() => setTab("checklist")}
            onGoBooking={() => setTab("booking")}
          />
        )}
        {tab === "booking" && (
          <BookingTab tripId={effective.id} bookings={effective.bookings} timezone={effective.timezone} />
        )}
        {tab === "checklist" && (
          <ChecklistTab tripId={effective.id} items={effective.checklists} />
        )}
        {tab === "expense" && <ExpenseTab trip={effective} />}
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
