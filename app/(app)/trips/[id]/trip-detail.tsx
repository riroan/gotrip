"use client";

import { UpLink } from "@/lib/up-link";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import { climateCityOn } from "@/lib/climate";
import { garbageCity } from "@/lib/garbage";
import { MapFullscreenDialog, SharedSpotSheet, TripSearchSheet } from "./sheets";
import { LocalGuideCard } from "./local-guide";
import { ArrowDown, ArrowUp, CloudOff, Search } from "lucide-react";
import { sheetLoads } from "@/components/ui/lazy-sheet";
import { type ComponentType, useState, useEffect, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { APIProvider } from "@vis.gl/react-google-maps";
import { useTripData, useUpdateTripTimezone, type TripDetail } from "@/lib/hooks/use-trip-data";
import { PlanView } from "./plan-view";
import { scrollToDay } from "./use-day-list-skipping";
import dynamic from "next/dynamic";
import { TripNotes } from "./trip-notes";
import { TodayView } from "./today-view";
import { TripTabBar, type TripTabValue } from "./trip-tab-bar";
import { LazyMapView } from "./map-view-lazy";
import { LocalClock } from "./local-clock";
import { RenderedAt } from "@/lib/hooks/use-now-minute";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { localDateIn, useTripLocalDate } from "@/lib/hooks/use-trip-local-date";
import { TripShareMenu } from "./trip-share-menu";
import { idleLoad } from "@/lib/idle-load";
import { reachable } from "@/lib/connection";
import { reloadOnce } from "@/lib/stale-app";
import { primeKeyboard } from "@/lib/prime-keyboard";
import type { SearchPick } from "./trip-search-sheet";
import { Button, EmptyState, iconButtonClass } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { formatDayMarker, parseRecord, parseSpot, parseTripTab, timezoneCity, todayDayIndex, type SharedSpot } from "@/lib/trip-helpers";
import { guessTimeZone } from "@/lib/timezone";

type Props = {
  initial: TripDetail;
  // 서버가 이 화면을 그린 시각 — 서비스워커가 준 옛 화면이면 기기에 저장된 더 새 데이터가 이기게
  renderedAt?: number;
  flash?: "created" | "updated" | null;
  initialTab?: TripTabValue;
  /** 홈 '경비 기록' 바로가기로 열림 — 금액 칸에 커서. 단축어가 금액·메모를 붙였으면 채워 둠 */
  record?: { amount?: string; memo?: string; cash?: boolean } | null;
};

// 예약·준비물·경비 탭은 처음 화면(대개 Today·Plan)엔 필요 없으니 따로 — 첫 로딩 JS 를 줄이고,
// 화면이 뜬 뒤 잠깐 쉬는 틈에 미리 받아 둠 (탭을 눌렀을 때 빈 화면이 안 보이게).
const loadBooking = () => import("./booking-tab").then((m) => m.BookingTab);
const loadChecklist = () => import("./checklist-tab").then((m) => m.ChecklistTab);
const loadExpense = () => import("./expense-tab").then((m) => m.ExpenseTab);
const TabLoading = () => <div className="flex-1 min-h-[60vh]" aria-busy="true" />;
// 신호가 없어 탭 코드를 못 받으면 그 탭만 — 여행 화면 전체가 오류 화면으로 바뀌어 다른 탭도 못 썼음
function TabMissing() {
  useEffect(() => {
    // 신호가 돌아오면 알아서 — 못 받은 조각은 화면을 새로 열어야 다시 받음.
    // 'online' 신호만 믿으면 막 붙는 순간의 실패로 그냥 지나가서, 이 화면을 보는 동안 가끔 두드려 봄
    const t = window.setInterval(() => void reachable(4_000).then((ok) => ok && reloadOnce()), 5_000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <EmptyState
      aboveTabBar
      icon={<CloudOff aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
      title="이 탭은 아직 저장되지 않았어"
      description="신호가 잡히면 저절로 열려. 다른 탭은 그대로 볼 수 있어."
      action={<Button onClick={() => window.location.reload()}>다시 열기</Button>}
    />
  );
}
const orMissing =
  <P extends object>(load: () => Promise<ComponentType<P>>) =>
  () =>
    load().catch(async (e: unknown) => {
      // 서버엔 닿는데 조각만 없음 = 새 버전이 올라온 것 — error.tsx 가 앱을 새로 엶
      if (typeof window === "undefined" || (await reachable(4_000))) throw e;
      return TabMissing as ComponentType<P>;
    });
const BookingTab = dynamic(orMissing(loadBooking), { loading: TabLoading });
const ChecklistTab = dynamic(orMissing(loadChecklist), { loading: TabLoading });
const ExpenseTab = dynamic(orMissing(loadExpense), { loading: TabLoading });

/** 홈에 있는 동안 받아 둘 나머지 — 홈만 보고 지하철에 타도 탭·시트가 열리게 */
export const REST = [loadExpense, loadChecklist, loadBooking, ...sheetLoads];

export function TripDetailClient({ initial, renderedAt, flash, initialTab = "plan", record = null }: Props) {
  const { data: trip } = useTripData(initial.id, initial, renderedAt);
  const [tab, setTabState] = useState<TripTabValue>(initialTab);
  const tabRef = useRef(tab);
  const timezone = trip?.timezone ?? initial.timezone;
  // 탭을 URL(?tab=) 에 기록 — iOS 가 백그라운드 앱을 종료했다 다시 열어도 보던 탭 유지.
  // replaceState 는 Next app router 가 지원(서버 왕복 없음). 생성/수정 flash 파라미터는
  // 함께 제거해 새로고침 시 토스트가 다시 뜨지 않게.
  // 체크리스트 '살 것' → 경비 탭으로 넘길 메모
  const [expensePrefill, setExpensePrefill] = useState<{ memo: string; category?: string; amount?: string; cash?: boolean; key: number; dayIdx?: number } | null>(
    () => (record ? { ...record, memo: record.memo ?? "", key: 1 } : null),
  );
  // 찾기 — 고른 항목을 그 탭에 넘겨 스크롤·강조. key 는 같은 걸 다시 골라도 움직이게.
  const [searchOpen, setSearchOpen] = useState(false);
  const [found, setFound] = useState<{ pick: SearchPick; key: number } | null>(null);
  // 탭마다 보던 자리 — 전엔 Plan 아래쪽을 보다가 경비를 누르면 경비 목록 한가운데가 나왔음.
  // 날짜가 바뀌면 잊음 (어제 보던 자리보다 오늘이 먼저)
  const scrolls = useRef<Partial<Record<TripTabValue, { y: number; day: string }>>>({});
  const [planSeen, setPlanSeen] = useState<{ on: string; idx: number } | null>(null);
  const spiedDay = useRef(0);
  const shownTab = useRef(tab);
  const openTab = useCallback((next: TripTabValue, keepPlace = true) => {
    if (next === tabRef.current) return;
    // 탭 둘을 빠르게 누르면 앞의 탭은 그려진 적이 없음 — 지금 자리는 실제로 보이던 탭의 것
    if (keepPlace && shownTab.current === tabRef.current) {
      const day = localDateIn(timezone);
      scrolls.current[tabRef.current] = { y: window.scrollY, day };
      if (tabRef.current === "plan") setPlanSeen({ on: day, idx: spiedDay.current });
    }
    tabRef.current = next;
    setTabState(next);
    if (next !== "expense") setExpensePrefill(null);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.searchParams.delete("created");
    url.searchParams.delete("updated");
    for (const k of ["record", "amount", "memo", "cash"]) url.searchParams.delete(k);
    window.history.replaceState(null, "", url);
  }, [timezone]);
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (shownTab.current === tab) return;
    shownTab.current = tab;
    const at = scrolls.current[tab];
    // 처음 여는 탭은 맨 앞부터 (여행 이름 줄이 보이던 만큼은 그대로)
    const top = contentRef.current ? contentRef.current.getBoundingClientRect().top + window.scrollY : 0;
    window.scrollTo({ top: at && at.day === localDateIn(timezone) ? at.y : Math.min(window.scrollY, top) });
  }, [tab, timezone]);
  const setTab = useCallback(
    (next: TripTabValue) => {
      setFound(null); // 탭을 직접 바꾸면 찾기 강조는 끝 — 돌아왔을 때 다시 끌려가지 않게
      // 지금 탭을 다시 누르면 맨 위로 (iOS 탭바 관례). 이미 맨 위면 바로 적게 — 경비는 금액, 체크리스트는 빠른 추가 칸
      if (next === tabRef.current) {
        // (처음 연 탭은 여행 이름 줄만큼 내려가 있어서 '맨 위' 가 아니라 그 칸이 보이는지로)
        const quick = document.querySelector<HTMLInputElement>("[data-quick-input]");
        const r = quick?.getBoundingClientRect();
        const seen = window.innerHeight * (window.scrollY <= 40 ? 0.85 : 0.5); // 빈 목록은 적는 칸이 화면 가운데
        if (quick && r && r.top >= 0 && r.bottom < seen) quick.focus();
        else window.scrollTo({ top: 0, behavior: "smooth" });
      }
      else openTab(next);
    },
    [openTab],
  );
  const onSearchPick = useCallback(
    (pick: SearchPick) => {
      setFound({ pick, key: Date.now() });
      openTab(pick.kind === "place" || pick.kind === "day" ? "plan" : pick.kind === "check" ? "checklist" : pick.kind);
    },
    [openTab],
  );
  // 찾기에서 고른 날로 — Plan 이 다 그려진 다음 ('오늘로 스크롤' 이 먼저 돎)
  const dayPick = found?.pick.kind === "day" ? found.pick.idx : undefined;
  const wentTo = useRef(0);
  useEffect(() => {
    if (dayPick === undefined || !found || tab !== "plan" || wentTo.current === found.key) return;
    wentTo.current = found.key;
    window.setTimeout(() => scrollToDay(document.querySelector<HTMLElement>(`[data-day-idx="${dayPick}"]`), "auto"), 60);
  }, [found, dayPick, tab]);
  const foundFor = <K extends SearchPick["kind"]>(kind: K) =>
    found?.pick.kind === kind ? { ...(found.pick as Extract<SearchPick, { kind: K }>), key: found.key } : null;
  useEffect(() => {
    // 시트도 전부 — 붙어 있는 화면 것만 받으면, 오늘 탭만 보다 신호가 끊겼을 때 예약 추가가 안 열렸음
    idleLoad(...REST);
  }, []);
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(null);
  // Plan 탭 상단의 작은 지도 strip 접기/펼치기. 기본 펼침. 사용자 토글로만 변경 —
  // 이전엔 스크롤 240px 초과시 자동 collapse 였으나, 사용자가 "지도가 사라졌다 / 전체화면 진입
  // 경로가 없어졌다" 고 인지하던 회귀 (collapse 시 expand icon 까지 같이 가려짐). 통제권 회수.
  // 지도 접기는 이 기기에 기억 — 지도를 잘 안 보는 사람이 매번 다시 접지 않게
  const [planMapCollapsedRaw, setPlanMapCollapsedRaw] = useLocalStorageString("gotrip:plan-map-collapsed");
  // Plan 스크롤 → strip 지도 동기화용 활성 Day.
  const [activeDayIdx, setActiveDayIdx] = useState<number | "all">(0);
  // 지도의 Day 칩 → 목록도 그 Day 로 스크롤 ("전체" 는 스크롤 안 함)
  const spyPausedUntil = useRef(0);
  const selectDayFromMap = useCallback((idx: number | "all") => {
    setActiveDayIdx(idx);
    if (idx === "all") return;
    const el = document.querySelector<HTMLElement>(`[data-day-idx="${idx}"]`);
    if (!el) return;
    spyPausedUntil.current = Date.now() + 900;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollToDay(el, reduce ? "auto" : "smooth");
  }, []);
  // PlanView 는 memo — 콜백이 매 렌더 새로 만들어지면 스크롤로 Day 가 바뀔 때마다
  // 목록 전체가 다시 그려지고 스크롤 리스너도 다시 붙음 (90개 일정에서 폰이 버벅).
  const onSpyDay = useCallback((idx: number) => {
    // 지도 칩으로 스크롤하는 동안엔 중간 Day 로 칩이 깜빡이지 않게 무시
    spiedDay.current = idx;
    if (Date.now() < spyPausedUntil.current) return;
    setActiveDayIdx(idx);
  }, []);
  // 전체 지도 Dialog (Map 탭 대체). Plan/Today 의 expand 버튼,
  // DayItemRow "지도에서 보기" 메뉴가 모두 이 Dialog 를 띄움.
  const [mapDialogOpen, setMapDialogOpen] = useState(false);
  const focusMap = useCallback((placeId: number) => {
    setSelectedPlaceId(placeId);
    setMapDialogOpen(true);
  }, []);
  const { show } = useToast();
  // 예전 방식(localTime=false) 예약은 기기 시간대로 표시돼 서버(UTC)가 시각을 알 수 없음 →
  // hydration 불일치 방지로 클라이언트가 붙은 뒤에만 포함 (한 프레임 뒤 나타남).
  const hydrated = useHydrated();
  const loaded = trip ?? initial;
  const effective = hydrated
    ? loaded
    : { ...loaded, bookings: loaded.bookings.filter((b) => b.localTime) };

  // 느리거나 끊기면 서비스워커가 저장해 둔 화면(다른 탭·다른 금액으로 그려진 것일 수 있음)을 주므로 지금 주소를 한 번 더 확인.
  // 예전엔 비행기 모드에서 장보기를 열어 두고 앱을 다시 켜면 다른 탭이, 단축어로 열면 금액이 빈 칸이나 지난번 것이 떴음.
  // ?record=1 은 한 번만 쓰고 주소에서 지움 — 새로고침하면 다시 커서가 튀지 않게 (tab=expense 로 남김)
  const urlRead = useRef(false);
  // 구글 지도에서 공유해 온 장소 (/go/spot)
  const [shared, setShared] = useState<SharedSpot | null>(null);
  useEffect(() => {
    if (urlRead.current) return;
    urlRead.current = true;
    const url = new URL(window.location.href);
    const asked = parseRecord(Object.fromEntries(url.searchParams));
    if (JSON.stringify(asked) !== JSON.stringify(record))
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소는 화면이 붙은 뒤에만 믿을 수 있음
      setExpensePrefill(asked && { ...asked, memo: asked.memo ?? "", key: Date.now() });
    if (asked) {
      for (const k of ["record", "amount", "memo", "cash"]) url.searchParams.delete(k);
      url.searchParams.set("tab", "expense");
      window.history.replaceState(null, "", url);
    }
    const spot = parseSpot(Object.fromEntries(url.searchParams));
    if (spot) {
      for (const k of ["spot", "title", "text", "url"]) url.searchParams.delete(k);
      window.history.replaceState(null, "", url);
      setShared(spot);
    }
    openTab(asked ? "expense" : (parseTripTab(url.searchParams.get("tab")) ?? (todayDayIndex(initial.days, initial.timezone) >= 0 ? "today" : "plan")), false);
    // 화면이 붙을 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 생성/수정 직후 한 번만 토스트 (effect 가 두 번 돌아도 한 번 — 개발 모드에서 토스트가 두 개 떴음)
  const flashed = useRef(false);
  useEffect(() => {
    if (flashed.current) return;
    flashed.current = true;
    if (flash === "created") {
      show({
        variant: "success",
        title: "여행이 만들어졌어",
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

  // PlanView 는 memo — 찾기를 안 쓸 땐 같은 참조(null)로
  const focusPlace = useMemo(
    () => (found?.pick.kind === "place" ? { id: found.pick.id, key: found.key } : null),
    [found],
  );
  // 핀이 하나도 없는 새 여행이면 접어서 시작 — 빈 지도가 화면 1/3 을 차지하지 않게 (직접 펼치면 그대로)
  const planMapCollapsed = planMapCollapsedRaw === "1" || (planMapCollapsedRaw == null && !effective.places.some((p) => p.lat != null));
  const setPlanMapCollapsed = (f: (c: boolean) => boolean) => setPlanMapCollapsedRaw(f(planMapCollapsed) ? "1" : "0");
  const totalPlaces = effective.places.length;
  // 날짜가 바뀌면(자정·밤새 백그라운드 후 복귀) 다시 그림 — todayDayIndex 를 쓰는 하위 화면도 함께
  const localDate = useTripLocalDate(effective.timezone);
  const todayIdx = effective.days.findIndex((d) => d.date.slice(0, 10) === localDate);
  // Google Maps API key. APIProvider 는 페이지에 단 하나만 — 탭 전환으로
  // 인스턴스가 unmount/remount 되면 google.maps.importLibrary 가 깨짐
  // ("google.maps.Map is not a constructor"). 그래서 여기 한 곳에서만 mount.
  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const content = (
    <div className="flex-1 flex flex-col">
      {/* 폰에선 글로벌 헤더가 숨겨짐(HideOnTripDetail) → 노치·Dynamic Island 회피를 여기서. */}
      <div className="px-5 pt-[calc(env(safe-area-inset-top)+1rem)] md:pt-4 pb-4 border-b border-[var(--color-line)]">
        {/* 데스크탑: 아래 탭 내용과 같은 폭으로 가운데 정렬 */}
        <div className="md:max-w-3xl md:mx-auto md:px-5">
        <div className={cn("flex items-center gap-2 max-[359px]:gap-0.5 mb-3", todayIdx >= 0 && "max-md:mb-1")}>
          {/* 홈도 미리 받아 둠 — 그새 바뀐 건 홈이 열리면서 새로 받음 (RefreshOnNewDay) */}
          <UpLink href="/" prefetch aria-label="뒤로" className={iconButtonClass("md", "-ml-2")}>
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
              <path
                d="M15 18l-6-6 6-6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </UpLink>

          <div className="flex-1 min-w-0">
            {/* 320px 에선 한 줄에 6자뿐이라 두 줄까지 */}
            <h1 className="text-title font-bold tracking-tight truncate max-[359px]:line-clamp-2 max-[359px]:whitespace-normal max-[359px]:leading-tight">
              {effective.title}
            </h1>
            {/* 여행 중 폰에선 기간 대신 며칠째·며칠 남았는지 — 아래 칩 줄이 어느 탭에서나 한 줄을 차지하던 것을 여기로 */}
            {todayIdx >= 0 && (
              <p className="md:hidden text-micro font-mono mt-0.5 whitespace-nowrap text-[var(--color-cyan)] font-semibold">
                D{todayIdx + 1}
                <span className="font-normal text-[var(--color-text-3)]">
                  {todayIdx < effective.days.length - 1
                    ? ` / ${effective.days.length} · 귀국 D-${effective.days.length - 1 - todayIdx}`
                    : " · 마지막 날"}
                </span>
              </p>
            )}
            <p className={cn("text-micro text-[var(--color-text-3)] font-mono mt-0.5 whitespace-nowrap", todayIdx >= 0 && "max-md:hidden")}>
              {/* 폰에선 요일을 빼서 도시 이름까지 한 줄에 (아이콘 3개 옆에서 'T…' 로 잘리던 것) */}
              {[effective.startDate, effective.endDate].map((d, i) => {
                const [md, wd] = formatDayMarker(d).split(" ");
                return (
                  <span key={i}>
                    {i > 0 && " – "}
                    {md}
                    <span className="hidden sm:inline"> {wd}</span>
                  </span>
                );
              })}
              {/* 320px(아이폰 확대 모드)에선 도시를 빼서 날짜가 잘리지 않게 */}
              <span className="hidden min-[360px]:inline"> · {timezoneCity(effective.timezone)}</span>
            </p>
          </div>

          {/* PDF 내보내기 — 여행 기록 v2 Stage 4. UI 일단 숨김 (사용자 결정).
              backend (/api/trips/[id]/pdf, lib/pdf/trip-export.tsx, NotoSansKR 폰트) 그대로 살아있음.
              직접 URL 로는 여전히 다운로드 가능. 다시 노출하려면 아래 block uncomment.
          <a
            href={`/api/trips/${effective.id}/pdf`}
            download
            aria-label="PDF 내보내기"
            className="tap-target inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-[var(--radius-pill)] border border-[var(--color-line)] text-micro font-mono font-bold tracking-wider uppercase text-[var(--color-text-2)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)] transition-colors"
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

          {/* 찾기 — 장소·예약·경비·메모·회화를 한 칸에서 */}
          <button
            type="button"
            onClick={() => {
              primeKeyboard(); // 탭 이벤트 안에서 — iOS 키보드
              setSearchOpen(true);
            }}
            aria-label="여행에서 찾기"
            className={iconButtonClass("md")}
          >
            <Search aria-hidden className="w-5 h-5" />
          </button>
          {/* 현지 가이드 · 더보기(여행 정보 수정·공유) */}
          <LocalGuideCard timezone={effective.timezone} city={climateCityOn(effective, effective.days[todayIdx]?.date.slice(0, 10))} notes={effective.notes} trash={garbageCity(effective, effective.days[todayIdx]?.date.slice(0, 10))} variant="icon" className={iconButtonClass("md")} months={[...new Set(effective.days.map((d) => Number(d.date.slice(5, 7))))]} />
          <TripShareMenu trip={effective} onOpenMap={totalPlaces > 0 ? () => setMapDialogOpen(true) : undefined} />
        </div>

        {/* stats — 한 줄 가로 스크롤. 좁은 폭에서 칩이 잘려도 가로 스크롤로 노출. */}
        <div
          className={cn(
            "-mx-1 px-1 flex flex-wrap items-center gap-2 text-micro font-mono tracking-wider uppercase text-[var(--color-text-3)]",
            // 여행 중 폰에선 현지 시각 칩이 있을 때만 (지도는 ⋮ 메뉴에)
            todayIdx >= 0 && "max-md:not-has-[[data-clock]]:hidden",
          )}
        >
          {/* 여행 중엔 TODAY 칩(D4 · 귀국 D-26)이 기간을 알려 줘서 빼기 — 좁은 폰에서 칩이 두 줄 되던 것 */}
          {todayIdx < 0 && (
            <Stat>
              <b className="text-[var(--color-text)] font-semibold">{effective.days.length}</b>{" "}
              days
            </Stat>
          )}
          <Stat
            onClick={totalPlaces > 0 ? () => setMapDialogOpen(true) : undefined}
            label={`장소 ${totalPlaces}곳 — 전체 지도 열기`}
          >
            <b className="text-[var(--color-text)] font-semibold">{totalPlaces}</b>{" "}
            places
          </Stat>
          {todayIdx >= 0 && (
            <Stat tone="live" className="max-md:hidden">
              TODAY · D{todayIdx + 1}
              {/* 한 달 살기 — 며칠 남았는지가 더 궁금함 */}
              {effective.days.length >= 14 && todayIdx < effective.days.length - 1 && (
                <span className="normal-case"> · 귀국 D-{effective.days.length - 1 - todayIdx}</span>
              )}
            </Stat>
          )}
          <LocalClock
            timeZone={effective.timezone}
            render={(label) => (
              <Stat className="normal-case">
                <span data-clock>{label}</span>
              </Stat>
            )}
          />
        </div>
        <TzNudge tripId={effective.id} title={effective.title} timezone={effective.timezone} />
        <TripNotes tripId={effective.id} notes={effective.notes} longStay={effective.days.length >= 14} timezone={effective.timezone} city={garbageCity(effective)} />
        </div>
      </div>

      {/* 탭 바 — 데스크탑 top underline / 모바일 bottom nav. responsive Tailwind 분기. */}
      <TripTabBar value={tab} onChange={setTab} />

      <div ref={contentRef} className="flex-1 flex flex-col">
        {tab === "plan" && (
          // 넓은 화면(1024px+)은 지도(왼쪽, 화면 높이만큼 고정) + 일정(오른쪽) 2단
          <div
            className={cn(
              "lg:grid lg:grid-cols-2 lg:items-start",
              // 지도를 접었거나 못 불러왔으면 그만큼 위로 — 예전엔 '오늘로' 를 눌러도 전날이 먼저 보였음
              planMapCollapsed
                ? "max-lg:[--day-scroll-margin:calc(var(--header-h)+var(--tabbar-h)+40px)]"
                : "max-lg:has-[[data-map-down]]:[--day-scroll-margin:calc(var(--header-h)+var(--tabbar-h)+2.25rem+12px)]",
            )}
          >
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
              data-map-strip
              className="sticky z-[20] bg-[var(--color-app)] lg:border-r lg:border-[var(--color-line)]"
              style={{
                // 헤더 실 높이 = paddingTop(max(env, 12px)) + IconButton(32px) + paddingBottom(12px)
                //   - 노치 없는 환경(env=0): 12+32+12 = 56px
                //   - iPhone 16 Pro(env~59px): 59+32+12 = 103px
                // 이전엔 calc(env + 56) 으로 두 환경 다 잘못 — 노치 환경에서 12px sliver gap.
                // max() 로 두 케이스 다 헤더 실 높이와 정확히 정렬.
                // transition: top — Dynamic Island 가 라이브 액티비티/통화로 길어질 때
                // env(safe-area-inset-top) 이 동적으로 바뀌면 sticky 가 점프. 0.2s 트랜지션으로 완화.
                // 글로벌 헤더(+데스크탑 탭 바) 바로 아래 — globals.css --header-h, --tabbar-h
                top: "calc(var(--header-h) + var(--tabbar-h))",
                transition: "top 0.2s var(--ease-out)",
                isolation: "isolate",
                willChange: "transform",
              }}
            >
              <div
                // 2단(lg)에선 접기 없이 항상 화면 높이만큼
                className={cn("peer overflow-hidden lg:!h-[var(--plan-map-h)] lg:!opacity-100", !planMapCollapsed && "max-lg:has-[[data-map-down]]:!h-9")}
                // height + opacity 동시 트랜지션으로 collapse 가 더 부드럽게 보임.
                // height 만 transition 시 220→0 사이 빈 공간이 잠깐 깜빡거림.
                // ease-out 으로 마지막에 settle — 사용자 의도 반영된 느낌.
                style={{
                  // 폰 28%(최대 220px) / 데스크탑 45%(최대 440px) — globals.css --map-strip-h
                  height: planMapCollapsed ? 0 : "var(--plan-map-h)",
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
                  onDayIdxChange={selectDayFromMap}
                />
              </div>
              {/* 접기/펼치기 토글 — 화살표만, 배경 없음. 행 전체가 터치 영역.
                  h-7 (28px) + tap-target 으로 hit area 40px 확보 — 자주 누르는 영역이라 24px 은 부족. */}
              <button
                type="button"
                onClick={() => setPlanMapCollapsed((c) => !c)}
                aria-label={planMapCollapsed ? "지도 펼치기" : "지도 접기"}
                aria-expanded={!planMapCollapsed}
                className={cn(
                  "lg:hidden pressable tap-target w-full h-7 flex items-center justify-center border-b border-[var(--color-line)] bg-[var(--color-app)] text-[var(--color-text-3)] hover:text-[var(--color-text-2)] transition-colors",
                  // 지도가 안 뜨는 동안은 접을 것도 없음
                  !planMapCollapsed && "peer-has-[[data-map-down]]:hidden [[data-offline]_&]:hidden",
                )}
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
            <div className="px-5 pt-5 pb-[calc(140px+env(safe-area-inset-bottom))] md:pb-28 md:max-w-3xl md:mx-auto md:w-full">
              <PlanView
                trip={effective}
                todayIdx={todayIdx}
                over={localDate > effective.endDate.slice(0, 10)}
                selectedPlaceId={selectedPlaceId}
                onFocusMap={focusMap}
                focusPlace={focusPlace}
                startAtToday={planSeen?.on !== localDate}
                openAtDay={dayPick ?? (planSeen?.on === localDate ? planSeen.idx : undefined)}
                onActiveDayChange={onSpyDay}
              />
            </div>
            {/* 긴 여행에서 다른 날을 보다가 오늘로 한 번에 — 엄지 닿는 아래쪽 */}
            {todayIdx >= 0 && typeof activeDayIdx === "number" && activeDayIdx !== todayIdx && (
              <button
                type="button"
                onClick={() => selectDayFromMap(todayIdx)}
                style={{ bottom: "calc(env(safe-area-inset-bottom) + var(--jump-today-bottom))" }}
                className="pressable fixed z-30 left-1/2 lg:left-3/4 -translate-x-1/2 [--jump-today-bottom:5.25rem] md:[--jump-today-bottom:1.5rem] inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[var(--color-elevated)] border border-[var(--color-line-2)] shadow-[var(--shadow-float)] text-caption font-semibold text-[var(--color-cyan)]"
              >
                {todayIdx < activeDayIdx ? (
                  <ArrowUp aria-hidden className="w-4 h-4" />
                ) : (
                  <ArrowDown aria-hidden className="w-4 h-4" />
                )}
                오늘 D{todayIdx + 1}로
              </button>
            )}
          </div>
        )}
        <RenderedAt value={renderedAt ?? null}>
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
            onRecordExpense={(memo, category, dayIdx) => {
              setExpensePrefill({ memo, category, dayIdx, key: Date.now() });
              delete scrolls.current.expense; // 기록 칸부터 보이게
              setTab("expense");
            }}
          />
        )}
        {tab === "booking" && (
          <BookingTab trip={effective} tripId={effective.id} bookings={effective.bookings} timezone={effective.timezone} tripStart={effective.startDate} tripEnd={effective.endDate} places={effective.places} days={effective.days} focus={foundFor("booking")} />
        )}
        {tab === "checklist" && (
          <ChecklistTab
            tripId={effective.id}
            items={effective.checklists}
            timezone={effective.timezone}
            days={effective.days.length}
            months={[...new Set(effective.days.map((d) => Number(d.date.slice(5, 7))))]}
            traveling={todayIdx >= 0}
            over={!!localDate && !!effective.days.length && effective.days[effective.days.length - 1].date.slice(0, 10) < localDate}
            focus={foundFor("check")}
            onRecordExpense={(memo) => {
              // 생필품·장보기류는 '생활', 나머지는 '쇼핑'
              const living = /생필품|세제|장보기|휴지|샴푸|치약|수건|식재료|마트|슈퍼/.test(memo);
              setExpensePrefill({ memo, category: living ? "living" : "shopping", key: Date.now() });
              delete scrolls.current.expense;
              setTab("expense");
            }}
          />
        )}
        {tab === "expense" && <ExpenseTab key={expensePrefill?.key} trip={effective} prefill={expensePrefill} focus={foundFor("expense")} />}
        </RenderedAt>
      </div>

      <TripSearchSheet trip={effective} open={searchOpen} onOpenChange={setSearchOpen} onPick={onSearchPick} />

      <SharedSpotSheet trip={effective} todayIdx={todayIdx} spot={shared} onClose={() => setShared(null)} />

      {/* 전체 지도 Dialog — Map 탭 대체. mapDialogOpen 으로 통제. */}
      <MapFullscreenDialog
        open={mapDialogOpen}
        onOpenChange={setMapDialogOpen}
        trip={effective}
        selectedPlaceId={selectedPlaceId}
        onSelectPlace={setSelectedPlaceId}
        // "지도에서 보기"로 고른 곳의 날 → Today 탭이면 오늘 → Plan 에서 보던 날
        initialDayIdx={(() => {
          const placeDay = selectedPlaceId == null ? -1 : effective.days.findIndex((d) => d.items.some((it) => it.placeId === selectedPlaceId));
          return placeDay >= 0 ? placeDay : tab === "today" && todayIdx >= 0 ? todayIdx : activeDayIdx;
        })()}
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

// 제목은 "간사이 1달"인데 시간대가 한국 — 시간대가 틀리면 통화·현지 가이드·근처 찾기 칩이 전부 한국 기준이 됨.
// 제목에서 추측한 시간대와 다를 때만 한 줄로 묻고, 한 번 탭으로 고침. "아니야" 는 이 기기에서 다시 안 물음.
// "일본" → "일본으로", "호주" → "호주로" (받침 없거나 ㄹ 받침이면 "로")
function ro(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const jong = code >= 0 && code <= 11171 ? code % 28 : 0;
  return `${word}${jong === 0 || jong === 8 ? "로" : "으로"}`;
}

function TzNudge({ tripId, title, timezone }: { tripId: number; title: string; timezone: string }) {
  const guess = guessTimeZone(title);
  const [dismissed, setDismissed] = useLocalStorageString(`gotrip:tz-nudge:${tripId}`);
  const update = useUpdateTripTimezone(tripId);
  if (!guess || guess === timezone || dismissed != null) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-micro text-[var(--color-text-3)]">
      <span>
        시간대가 {ro(timezoneCity(timezone))} 돼 있어 — {timezoneCity(guess)} 여행 아니야?
      </span>
      <button type="button" onClick={() => update.mutate(guess)} className="pressable tap-target tap-text font-semibold text-[var(--color-cyan)]">
        {ro(timezoneCity(guess))} 바꾸기
      </button>
      <button type="button" onClick={() => setDismissed("1")} className="pressable tap-target tap-text">
        아니야
      </button>
    </div>
  );
}

function Stat({
  children,
  tone,
  className,
  onClick,
  label,
}: {
  children: React.ReactNode;
  tone?: "live";
  className?: string;
  /** 누를 수 있는 칩 (예: 장소 수 → 전체 지도) */
  onClick?: () => void;
  label?: string;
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
  const cls = cn(
    "inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] whitespace-nowrap shrink-0",
    onClick && "pressable tap-target uppercase hover:brightness-125",
    className,
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={label} className={cls} style={style}>
        {children}
      </button>
    );
  }
  return (
    <span className={cls} style={style}>
      {children}
    </span>
  );
}
