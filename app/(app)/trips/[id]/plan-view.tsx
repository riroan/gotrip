"use client";

// Plan 뷰 코디네이터: DndContext 셋업 + 드래그 종료 시 layout reconcile +
// 자동 스크롤 + 스크롤 스파이 + 다이얼로그 트리거. 시각/순수 로직은 형제 파일들로 분리:
//   - plan-view-helpers.ts          (parseDraggable / parseOver / 시간 상태 / 색 / 상수)
//   - plan-view-day-box.tsx         (Day 박스 + droppable)
//   - plan-view-day-item-row.tsx    (item row + draggable + grip / drag preview)
//   - lib/hooks/use-plan-view-state (드래그 힌트 + Day 접기/펼치기 영속 상태)
import { cn } from "@/lib/utils";
import { ChevronDown, Landmark, ListPlus, Plus } from "lucide-react";
import { busyAreas } from "@/lib/areas";
import { holidayOn } from "@/lib/holidays";
import { shutOnDay } from "@/lib/year-end";
import { formatDayMarker } from "@/lib/trip-helpers";
import { totalsByCurrency, formatMoney } from "@/lib/money";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  savedItemId,
  tripKey,
  useLayoutMutation,
  useDeletePlaceWithUndo,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import {
  usePlanHint,
  useDayCollapse,
} from "@/lib/hooks/use-plan-view-state";
import { toLayout } from "@/lib/trip-layout";
import { CitySpotsSheet, DayItemDialog, DaySwapSheet, OutlineSheet, PlaceDialog, SpreadSheet } from "./sheets";
import type { OutlineOpen } from "./outline-sheet";
import { primeKeyboard } from "@/lib/prime-keyboard";
import { usePlanActions } from "./plan-view-actions";
import {
  DAY_ACCENTS,
  DROP_ANIMATION,
  findOriginalItem,
  makeParseOver,
  parseDraggable,
  sunnySwapTargets,
  type DragSource,
} from "./plan-view-helpers";
import { DayBox } from "./plan-view-day-box";
import { UnassignedPlaces } from "./unassigned-places";
import { revealElement } from "@/lib/reveal";
import { MonthCalendar } from "./plan-view-calendar";
import { haptic } from "@/lib/haptic";
import { useTripWeather } from "@/lib/hooks/use-weather";
import { bookingEventsOn, isMovingDay, reservedFor } from "@/lib/booking-time";
import { keepFree } from "@/lib/day-title";
import { isSunny } from "@/lib/weather";
import { weatherRegions } from "@/lib/weather-regions";
import { nearCity, sakuraOn } from "@/lib/sakura";
import { moveInfo, stayHomeOn, withinReach } from "@/lib/day-hops";
import { stayGaps } from "@/lib/stay-gaps";
import { scrollToDay, useDayListSkipping } from "./use-day-list-skipping";
import { DragPreview, GripIcon } from "./plan-view-day-item-row";

type Props = {
  trip: TripDetail;
  todayIdx: number;
  // 외부(Map → Plan 전환 등)에서 set 된 강조 대상 placeId. hover 로는 이제 변경되지 않음.
  selectedPlaceId: number | null;
  onFocusMap: (placeId: number) => void;
  /** 찾기에서 고른 장소 — key 가 바뀔 때마다 그 행으로 스크롤 + 강조 */
  focusPlace?: { id: number; key: number } | null;
  // 스크롤 스파이 — 현재 화면 상단에 가장 가까운 Day index 를 부모에 전달
  // (sticky 지도 strip 동기화용).
  onActiveDayChange?: (dayIdx: number) => void;
  // Today 탭에서 사용: 단일 Day 만 렌더 (다른 Day 안 그림).
  // undefined 면 모든 Day 렌더 (Plan 탭 기본).
  singleDayIdx?: number;
  /** 처음 열 때 오늘로 스크롤할지 — 보던 자리로 돌아온 것이면 false */
  startAtToday?: boolean;
  /** 열자마자 갈 날 (보던 자리·찾기에서 고른 날) */
  openAtDay?: number;
  // 끝난 여행 — 교통편 경고·경로 링크·'숙소 ?' 같은 '앞으로 할 일' 표시를 끔
  over?: boolean;
  // Today 탭에서 사용: 현재 시각 기준으로 item 시각 상태 계산 (past/now/upcoming).
  // undefined 면 시각 상태 적용 안 함 (Plan 탭 기본).
  now?: Date | null;
  // 여행 기록 v2 — Today 탭이 true 로 넘김. DayItemRow 의 visited/rating 인터랙션 활성.
  recordMode?: boolean;
};

export const PlanView = memo(function PlanView({
  trip,
  todayIdx,
  over,
  startAtToday = true,
  openAtDay,
  selectedPlaceId,
  onFocusMap,
  focusPlace,
  onActiveDayChange,
  singleDayIdx,
  now,
  recordMode,
}: Props) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const deletePlaceWithUndo = useDeletePlaceWithUndo(trip.id);

  const [dragging, setDragging] = useState<DragSource | null>(null);
  const [createDialog, setCreateDialog] = useState<
    // dayId null = 날짜 미정으로 추가
    { open: false } | { open: true; dayId: number | null }
  >({ open: false });
  const [itemDialog, setItemDialog] = useState<
    { open: false } | { open: true; itemId: number; placeId: number }
  >({ open: false });

  // 다른 날과 맞바꾸기 — 고르는 중인 Day
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const [spreadOpen, setSpreadOpen] = useState(false);
  // 하루 이름 (한 달 큰 그림) 시트
  const [outline, setOutline] = useState<OutlineOpen>(null);
  // 대표 명소 고르기 — 일본 도시만 있음 (lib/city-spots)
  const [spotsOpen, setSpotsOpen] = useState<{ dayId: number | null } | null>(null);
  const pickSpots = useCallback((dayId: number) => setSpotsOpen({ dayId }), []);
  const spotsHere = trip.timezone === "Asia/Tokyo";
  const onEditTitle = useCallback((dayId: number) => {
    primeKeyboard();
    setOutline({ dayId });
  }, []);

  const { hintOpen, dismissHint } = usePlanHint();
  // 찾기에서 고른 곳으로 바로 갈 땐 처음부터 다 그림 — 어림한 높이로 굴러가면 옆자리에 섬
  const [allAtOnce] = useState(singleDayIdx !== undefined || !!focusPlace);
  // 여기까지는 처음부터 진짜로 그림 — 오늘 근처, 보던 자리나 고른 날이 더 뒤면 거기까지
  const [nearUntil] = useState(Math.max(todayIdx, openAtDay ?? 0, 0) + 3);
  // 긴 여행(7일+) 중이면 지난 날은 기본으로 접어 둠 — 한 달 살기 중반에 지난 2주를 매번 스크롤하지 않게.
  // 한 번 펼치거나 접으면 그 선택이 저장돼 우선.
  const collapseDefaults = useMemo(() => {
    if (singleDayIdx !== undefined || trip.days.length < 7 || todayIdx <= 0) return {};
    return Object.fromEntries(trip.days.slice(0, todayIdx).map((d) => [d.id, true]));
  }, [singleDayIdx, trip.days, todayIdx]);
  const { collapsed, toggleCollapse, setAllCollapsed } = useDayCollapse(trip.id, collapseDefaults);
  const [dayListRef, settled, allDays] = useDayListSkipping(allAtOnce, collapsed);
  const allCollapsed = trip.days.length > 0 && trip.days.every((d) => collapsed[d.id]);

  // 선택된 항목이 바뀌면 해당 요소로 스크롤
  const rowRefs = useRef<Map<number, HTMLLIElement | null>>(new Map());

  // 찾기에서 고른 장소로 — 접힌 Day 면 펼친 뒤 스크롤 + 잠깐 테두리 강조.
  // 날짜 미정 장소는 그 목록으로.
  const goToPlace = useCallback(
    (placeId: number) => {
      // 여러 날에 있는 곳(단골 슈퍼)은 오늘 이후 첫 날, 없으면 마지막으로 간 날
      const has = trip.days.flatMap((d, i) => (d.items.some((it) => it.placeId === placeId) ? [i] : []));
      const idx = has.find((i) => i >= todayIdx) ?? has[has.length - 1];
      const day = idx == null ? undefined : trip.days[idx];
      if (day && collapsed[day.id]) toggleCollapse(day.id);
      setTimeout(() => {
        const el = day
          ? dayRefs.current.get(day.id)?.querySelector(`[data-place-id="${placeId}"]`)
          : document.querySelector('[aria-label="날짜 미정 장소"]');
        // 강조는 둥근 카드에 — 바깥 li 는 모서리가 각져서
        if (el) revealElement(el, el.querySelector("[data-row-label]") ?? el);
      }, 60);
    },
    [trip.days, todayIdx, collapsed, toggleCollapse],
  );
  const goToPlaceRef = useRef(goToPlace);
  useEffect(() => {
    goToPlaceRef.current = goToPlace;
  });
  useEffect(() => {
    if (selectedPlaceId == null) return;
    const el = rowRefs.current.get(selectedPlaceId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedPlaceId]);

  // 여행 중 Plan 탭을 열면 오늘 Day 로 스크롤 (3일차부터 매번 내려야 하던 불편).
  // 마운트 1회만 — 이후 사용자의 스크롤을 빼앗지 않음. 첫 Day 면 이미 위라 생략.
  const scrolledToToday = useRef(false);
  const latestToday = useRef(todayIdx);
  useEffect(() => {
    latestToday.current = todayIdx;
  }, [todayIdx]);
  useEffect(() => {
    if (!startAtToday || scrolledToToday.current || singleDayIdx !== undefined) return;
    scrolledToToday.current = true;
    // 어젯밤 저장본으로 열렸으면 바로 뒤에 날짜가 오늘로 바뀜 (use-trip-local-date) — 그다음에
    const toToday = () => {
      const day = trip.days[latestToday.current];
      if (day && latestToday.current > 0) dayRefs.current.get(day.id)?.scrollIntoView({ block: "start" });
    };
    requestAnimationFrame(toToday);
    // 지도를 못 불러와 띠가 한 줄로 줄면 오늘이 그만큼 아래로 밀리고 어제가 보고 있는 날로 잡힘 — 손대기 전(처음 몇 초)이면 다시 맞춤
    const strip = document.querySelector("[data-map-strip]");
    if (!strip || focusPlace || openAtDay != null) return; // 고른 곳·날로 여는 중이면 그대로
    const ro = new ResizeObserver(toToday);
    const touched = ["pointerdown", "touchstart", "wheel", "keydown"] as const;
    const stop = () => {
      ro.disconnect();
      clearTimeout(timer);
      touched.forEach((t) => window.removeEventListener(t, stop));
    };
    const timer = setTimeout(stop, 6000);
    ro.observe(strip);
    touched.forEach((t) => window.addEventListener(t, stop, { passive: true }));
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 찾기에서 고른 장소 (위의 '오늘로 스크롤' 다음에 — 탭을 막 연 경우에도 고른 곳이 이김)
  const focusKey = focusPlace?.key;
  useEffect(() => {
    if (focusPlace) goToPlaceRef.current(focusPlace.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  // 스크롤 스파이 — 화면 상단(스티키 헤더+탭+지도 아래) 에 가장 가까운 Day section 을
  // 활성 Day 로 판정. rAF throttle.
  const dayRefs = useRef<Map<number, HTMLElement | null>>(new Map());
  const lastReportedDayIdx = useRef<number>(-1);
  useEffect(() => {
    if (!onActiveDayChange) return;
    const cb = onActiveDayChange;
    let ticking = false;
    function detect() {
      ticking = false;
      // 스티키 영역(헤더·탭·지도 띠) 아래의 가시 영역과 가장 많이 겹치는 Day 를 활성으로.
      // "트리거 라인 통과" 방식보다 직관적 — 사용자가 보고 있는 Day 가 곧 활성 Day.
      // 지도 높이가 화면 폭에 따라 달라서 실제 지도 띠 아래 끝을 잼 (없으면 예전 값 286).
      // 2단(지도가 옆)이면 지도 띠는 위를 가리지 않으므로 헤더 아래(대략 지도 띠 top)부터.
      const strip = document.querySelector("[data-map-strip]")?.getBoundingClientRect();
      const stickyBottom = !strip ? 286 : strip.width < window.innerWidth * 0.8 ? strip.top : strip.bottom;
      const vh = window.innerHeight;
      let bestIdx = 0;
      let bestOverlap = -Infinity;
      let aligned = -1;
      trip.days.forEach((d, idx) => {
        const el = dayRefs.current.get(d.id);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const overlap = Math.min(r.bottom, vh) - Math.max(r.top, stickyBottom);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestIdx = idx;
        }
        // 지도 띠 바로 아래에 머리가 걸린 Day 가 우선 — 달력·칩으로 뛰어간 Day 가 빈 날(짧은 박스)이면
        // 아래의 긴 Day 가 더 많이 겹쳐서 지도가 다음 날을 보여 줬음
        if (aligned < 0 && r.top >= stickyBottom - 8 && r.top <= stickyBottom + 56) aligned = idx;
      });
      if (aligned >= 0) bestIdx = aligned;
      if (bestIdx !== lastReportedDayIdx.current) {
        lastReportedDayIdx.current = bestIdx;
        cb(bestIdx);
      }
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(detect);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    detect();
    return () => window.removeEventListener("scroll", onScroll);
  }, [trip.days, onActiveDayChange]);

  // 데스크탑(마우스)와 모바일(터치)로 명확히 분리. 예전엔 PointerSensor+TouchSensor 조합이었는데
  // 두 센서가 동일 touch 에 대해 경합하면서 모바일에서 드래그가 발동되지 않던 문제 있음.
  // 모바일은 탭과 구분 위해 delay 기반, 데스크탑은 즉시 활성을 위해 distance 기반.
  // 날짜별 쓴 돈 (지난 날·오늘의 Day 요약 줄에) — 한 달을 돌아볼 때 하루 씀씀이까지 한눈에
  const spentByDate = useMemo(() => {
    const m = new Map<string, TripDetail["expenses"]>();
    for (const e of trip.expenses) {
      const k = e.spentOn.slice(0, 10);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return new Map([...m].map(([k, list]) => [k, totalsByCurrency(list).map(([c, s]) => formatMoney(s, c)).join(" · ")]));
  }, [trip.expenses]);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(TouchSensor, {
      // delay 250: 180ms 였을 때 iPhone PWA 에서 grip 위에서 시작한 빠른 세로 스크롤이
      // 드래그로 잡히는 케이스가 있었음 (iOS 의 자연 탭 인식 ~200ms). 250 으로 올리되
      // Apple long-press 기본 500 보다는 빨라 "끌려고 했는데 안 끌리는" 답답함은 회피.
      activationConstraint: { delay: 250, tolerance: 12 },
    }),
    useSensor(KeyboardSensor),
  );

  const itemIndex = useMemo(() => {
    const map = new Map<
      number,
      { dayId: number; orderIndex: number; placeId: number }
    >();
    for (const d of trip.days) {
      for (let i = 0; i < d.items.length; i += 1) {
        const it = d.items[i];
        map.set(it.id, { dayId: d.id, orderIndex: i, placeId: it.placeId });
      }
    }
    return map;
  }, [trip.days]);

  // 날마다 묵는 도시 — 두 도시 이상 도는 여행에서만 Day 헤더에 (한 도시면 전부 같은 글자라 소음)
  const stayCities = useMemo(() => {
    const cities = trip.days.map((d) => {
      const h = stayHomeOn(trip, d.date.slice(0, 10));
      return h ? nearCity({ lat: h.lat!, lng: h.lng! }) : null;
    });
    return new Set(cities.filter(Boolean)).size >= 2 ? cities : null;
  }, [trip]);
  // 이름을 안 붙인 날도 달력에서 어디 가는 날인지 — 담긴 곳이 가장 많은 동네
  const areaNames = useMemo(() => {
    const byId = new Map(trip.places.map((p) => [p.id, p]));
    return trip.days.map((d) => (d.title ? null : (busyAreas(d.items.map((it) => byId.get(it.placeId)).filter((p) => p != null && p.category !== "stay") as TripDetail["places"], 1)[0]?.name ?? null)));
  }, [trip.days, trip.places]);
  // 묵는 도시 밖으로 나가는 날 (오사카에 묵으며 교토·나라) — 달력 칸에 그 도시 이름: "교토는 언제 가지?"
  const outCities = useMemo(() => {
    const byId = new Map(trip.places.map((p) => [p.id, p]));
    return trip.days.map((d) => {
      const h = stayHomeOn(trip, d.date.slice(0, 10));
      const hc = h && nearCity({ lat: h.lat!, lng: h.lng! });
      if (!hc) return null;
      for (const it of d.items) {
        const p = byId.get(it.placeId);
        const c = p && p.category !== "stay" && p.lat != null && p.lng != null ? nearCity({ lat: p.lat, lng: p.lng }) : null;
        if (c && c !== hc) return c;
      }
      return null;
    });
  }, [trip]);
  // 숙소 예약이 없는 밤 (숙소를 하나라도 넣은 여행) — 달력 칸에 '숙소 ?'
  const noStay = useMemo(() => {
    const gaps = stayGaps(trip.startDate, trip.endDate, trip.bookings);
    return trip.days.map((d) => gaps.some((g) => g.from <= d.date.slice(0, 10) && d.date.slice(0, 10) <= g.to));
  }, [trip]);
  const reach = useCallback((p: TripDetail["places"][number], iso: string) => withinReach(trip, p, iso), [trip]);
  const placeById = useMemo(() => {
    const m = new Map<number, TripDetail["places"][number]>();
    for (const p of trip.places) m.set(p.id, p);
    return m;
  }, [trip.places]);
  // 막 넣은 곳은 저장이 끝나면 임시 id 가 진짜 id 로 바뀜 — 시트를 열어 둔 채여도 같은 항목을 가리키게
  const isSame = (id: number, opened: number) => id === opened || id === savedItemId(opened);
  const dialogPlace = itemDialog.open ? (trip.places.find((p) => isSame(p.id, itemDialog.placeId)) ?? null) : null;
  // Day 헤더 날씨 (예보 범위 안의 날짜만 채워짐)
  const weather = useTripWeather(trip);
  // 달력·Day 벚꽃: 그날 있는 지역 (도쿄→교토 이동하는 여행)
  const weatherRegionList = weatherRegions(trip);
  const reachable = useCallback(
    (placeId: number, iso: string) => {
      const p = placeById.get(placeId);
      return !p || withinReach(trip, p, iso);
    },
    [trip, placeById],
  );
  // 비 예보 + 야외 일정인 날 → 바꿀 맑은 날 (오늘 이후, 야외 일정 없는 첫 날)
  const sunnySwap = useMemo(
    () =>
      sunnySwapTargets(
        trip.days,
        weather,
        placeById,
        Math.max(todayIdx, 0),
        (i) => {
          const d = trip.days[i];
          const events = bookingEventsOn(trip.bookings, d.date.slice(0, 10));
          // 도착·출발하는 날과 시각이 정해진 예약이 있는 날은 통째로 못 바꿈
          return (i === trip.days.length - 1 && i > 0) || keepFree(d.title) || isMovingDay(events) || events.some((e) => e.booking.kind !== "stay");
        },
        reachable,
      ),
    [trip, weather, placeById, todayIdx, reachable],
  );

  const parseOver = useMemo(() => makeParseOver(itemIndex), [itemIndex]);

  function onDragStart(e: DragStartEvent) {
    const src = parseDraggable(e.active.id);
    if (src) {
      const idx = itemIndex.get(src.itemId);
      if (idx) src.fromDayId = idx.dayId;
    }
    setDragging(src);
    // 모바일 long-press(180ms) 활성 시 햅틱 신호 — "드래그 시작됨" 인지 향상.
    // (iOS 는 long-press 타이머 후라 사용자 탭 call stack 밖 → 동작 안 할 수 있음)
    haptic();
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const src = parseDraggable(e.active.id);
    const tgt = parseOver(e.over?.id);
    // tgt 없음(=Day 밖으로 빼기) → 자연스럽게 snap back, 아무 동작 안 함.
    if (!src || !tgt) return;

    // parseDraggable 은 fromDayId 를 0 으로 초기화만 함. onDragStart 에서 꽂은 값은
    // dragging state 에 저장되지만 onDragEnd 의 src 는 새로 파싱되어 0 이 되어있음.
    // → 여기서 itemIndex 로 다시 룩업해야 출발 Day 를 제대로 찾음.
    const idx = itemIndex.get(src.itemId);
    if (!idx) return;
    src.fromDayId = idx.dayId;

    const next = structuredClone(trip) as TripDetail;

    // 출발 Day 에서 제거
    const fromDay = next.days.find((d) => d.id === src.fromDayId);
    if (!fromDay) return;
    fromDay.items = fromDay.items.filter((it) => it.id !== src.itemId);
    fromDay.items.forEach((it, i) => (it.order = i));

    // 목적 Day 에 삽입
    const toDay = next.days.find((d) => d.id === tgt.dayId);
    if (!toDay) return;
    let insertAt = toDay.items.length;
    if (tgt.kind === "itemBefore") {
      const insertIdx = toDay.items.findIndex((it) => it.id === tgt.itemId);
      insertAt = insertIdx < 0 ? toDay.items.length : insertIdx;
      // closestCorners 가 마지막 item 아래 영역에서도 그 마지막 item 을 over 로 잡아
      // 항상 "그 item 위" 에 삽입되던 문제 보정. active 의 중심 Y 가 over 중심보다
      // 아래면 +1 하여 "그 item 다음" 위치(맨 끝 포함)로 삽입.
      if (insertIdx >= 0) {
        const overRect = e.over?.rect;
        const activeRect =
          e.active.rect.current.translated ?? e.active.rect.current.initial;
        if (overRect && activeRect) {
          const overMidY = overRect.top + overRect.height / 2;
          const activeMidY = activeRect.top + activeRect.height / 2;
          if (activeMidY > overMidY) insertAt += 1;
        }
      }
    }
    const original = findOriginalItem(trip, src.itemId);
    if (!original) return;
    toDay.items.splice(insertAt, 0, { ...original });
    toDay.items.forEach((it, i) => (it.order = i));

    qc.setQueryData(tripKey(trip.id), next);

    layoutMut.mutate(toLayout(next));
  }

  // ---- swipe-to-delete 핸들러 ----
  // Day item swipe → Place 자체 삭제. 후보풀 개념이 없으므로 swipe 는 곧 삭제.
  // 확인 다이얼로그 대신 즉시 숨기고 "되돌리기" 토스트 (닫힐 때 서버 삭제).
  const deletePlace = deletePlaceWithUndo;

  // DayBox / DayItemRow 가 자기 정보로 호출 — 부모는 한 번만 useCallback.
  // Day item 편집 다이얼로그 열기.
  const onEditItem = useCallback((itemId: number, placeId: number) => {
    setItemDialog({ open: true, itemId, placeId });
  }, []);
  // Day 별 "+ 장소 추가" 다이얼로그 열기.
  const onAddPlace = useCallback((dayId: number) => {
    primeKeyboard(); // 탭 이벤트 안에서 호출돼야 iOS 키보드가 뜸 — setState 보다 먼저.
    setCreateDialog({ open: true, dayId });
  }, []);
  // 자동 스크롤용 row ref 등록 — placeId 별 매핑 유지.
  const onRegisterRowRef = useCallback(
    (placeId: number, el: HTMLLIElement | null) => {
      if (el) rowRefs.current.set(placeId, el);
      else rowRefs.current.delete(placeId);
    },
    [],
  );

  const {
    onToggleVisited,
    onAllVisited,
    onSetRating,
    moveItemToDay,
    swapDays,
    shiftFrom,
    fillTimes,
    delayToday,
    removeFromDay,
    optimizeDay,
    sortDayByTime,
    fitTime,
    suggestedStartFor,
    unassignedPlaces,
    assignToDay,
    assignMany,
  } = usePlanActions(trip, placeById, layoutMut);

  // 숙소는 하루에 넣는 곳이 아니라 빼고
  const spreadable = useMemo(() => unassignedPlaces.filter((p) => p.category !== "stay"), [unassignedPlaces]);

  // Day 행의 삭제 — 같은 장소가 다른 날에도 있으면('이 여행에서 다시 가기') 이 날 항목만 빼고,
  // 한 곳에만 있으면 예전처럼 장소 삭제. 단골 슈퍼 하루 빼다가 한 달 치 방문·별점이 다 사라지지 않게.
  const deleteFromRow = useCallback(
    (placeId: number, placeName: string, itemId?: number) => {
      const uses = trip.days.reduce((n, d) => n + d.items.filter((it) => it.placeId === placeId).length, 0);
      if (itemId != null && uses > 1) removeFromDay(itemId, "이 날에서만 뺐어 (다른 날은 그대로)");
      else deletePlace(placeId, placeName);
    },
    [trip.days, removeFromDay, deletePlace],
  );

  return (
    <>
      <DndContext
        // 고정 id — 없으면 dnd-kit 이 전역 카운터로 aria-describedby id 를 만들어
        // 서버/클라이언트 값이 달라 hydration mismatch 경고.
        id={`trip-dnd-${trip.id}`}
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        {/* 드래그 힌트 배너 — Today 탭 (singleDayIdx 정의됨, recordMode 활성) 에선 숨김.
            Today 는 1 day 만 보이고 Day 간 이동도 의미 없음. "Day 간 이동 가능" 메시지가 거짓. */}
        {/* 빈 여행 첫 화면 — 무엇부터 할지: 날짜 없이 가고 싶은 곳부터 모으기 (나중에 Day 로 보내기) */}
        {singleDayIdx === undefined && trip.places.length === 0 && (
          <section
            aria-label="시작하기"
            className="mb-5 rounded-[var(--radius-lg)] border border-[var(--color-cyan)]/40 bg-[color-mix(in_oklab,var(--color-cyan)_8%,transparent)] px-4 py-3.5"
          >
            <h2 className="text-body font-semibold">가고 싶은 곳부터 모아 봐</h2>
            <p className="mt-1 text-caption text-[var(--color-text-2)] leading-relaxed">
              날짜는 나중에 — 모아 둔 곳은 위쪽 &lsquo;날짜 미정&rsquo;에서 가까운 날로 보낼 수 있어. 구글 지도 링크를
              붙여넣거나 &lsquo;라멘&rsquo;처럼 메뉴로도 찾아.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                primeKeyboard();
                setCreateDialog({ open: true, dayId: null });
              }}
              className="pressable h-11 px-4 inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] text-body-s font-semibold"
            >
              <Plus aria-hidden className="w-4 h-4" />
              장소 모으기
            </button>
            {spotsHere && (
              <button
                type="button"
                onClick={() => setSpotsOpen({ dayId: null })}
                className="pressable h-11 px-3 inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-body-s font-semibold"
              >
                대표 명소에서
              </button>
            )}
            </div>
          </section>
        )}
        <AnimatePresence>
          {/* 옮길 일정이 2개는 있어야 의미 — 빈 여행 첫 화면에선 숨김 */}
          {hintOpen && !over && singleDayIdx === undefined && trip.days.reduce((n, d) => n + d.items.length, 0) >= 2 && (
            <motion.div
              key="hint"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="mb-5 rounded-[var(--radius-lg)] bg-[color-mix(in_oklab,var(--color-cyan)_8%,var(--color-surface))] border border-[color-mix(in_oklab,var(--color-cyan)_30%,var(--color-line))] px-4 py-3 flex items-start gap-3"
            >
              <GripIcon className="w-5 h-5 text-[var(--color-cyan)] shrink-0 mt-0.5" />
              <div className="flex-1 text-body-s leading-snug">
                <b className="text-[var(--color-text)]">왼쪽 손잡이로 드래그</b>.{" "}
                <span className="text-[var(--color-text-2)]">
                  Day 내에서 순서 바꾸기, Day 간 이동 가능.
                </span>
              </div>
              <button
                type="button"
                onClick={dismissHint}
                className="pressable tap-target w-7 h-7 shrink-0 flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
                aria-label="드래그 힌트 닫기"
              >
                <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
                  <path
                    d="M18 6 6 18M6 6l12 12"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 어느 Day 에도 없는 장소 — Plan 탭에서만 (Today 탭은 오늘 하루만 보여줌). */}
        {singleDayIdx === undefined && (
          <UnassignedPlaces
            places={unassignedPlaces}
            days={trip.days}
            placeById={placeById}
            fromIdx={Math.max(0, todayIdx)}
            onAssign={assignToDay}
            onDelete={deletePlace}
            onSpread={!over && spreadable.length >= 3 ? () => setSpreadOpen(true) : undefined}
            onEdit={(placeId) => setItemDialog({ open: true, itemId: 0, placeId })}
            bookings={trip.bookings}
            weather={weather}
            timezone={trip.timezone}
            reach={reach}
          />
        )}

        {/* 긴 여행(4일 이상)에서 Day 전체 접기/펼치기 — 장소 찾기는 위쪽 돋보기(여행 전체 찾기) */}
        {singleDayIdx === undefined && trip.days.length >= 4 && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 -mt-1 mb-2">
            {!over && (
              <button
                type="button"
                onClick={() => setOutline({ dayId: null })}
                className="pressable tap-target mr-auto whitespace-nowrap inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-[var(--color-line-2)] text-caption font-semibold text-[var(--color-cyan)]"
              >
                <ListPlus aria-hidden className="w-4 h-4" />
                {trip.days.length >= 14 ? "한 달 큰 그림 짜기" : "하루 이름 붙이기"}
              </button>
            )}
            {!over && spotsHere && trip.places.length > 0 && (
              <button
                type="button"
                onClick={() => setSpotsOpen({ dayId: null })}
                className="pressable tap-target inline-flex items-center gap-1 h-9 text-caption text-[var(--color-text-2)] whitespace-nowrap"
              >
                <Landmark aria-hidden className="w-4 h-4" />
                명소 담기
              </button>
            )}
            <button
              type="button"
              onClick={() => setAllCollapsed(trip.days.map((d) => d.id), !allCollapsed)}
              className="pressable tap-target tap-text whitespace-nowrap text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)] px-1"
            >
              {allCollapsed ? "모두 펼치기" : "모두 접기"}
            </button>
          </div>
        )}

        {/* 2주+ 여행: 달력에서 날짜를 눌러 그 Day 로 (접혀 있으면 펼침) */}
        {singleDayIdx === undefined && trip.days.length >= 14 && (
          <MonthCalendar
            days={trip.days}
            timezone={trip.timezone}
            weather={weather}
            closedDay={(d) =>
              !over && trip.days.indexOf(d) >= todayIdx && d.items.some((it) => !it.visitedAt && shutOnDay(placeById.get(it.placeId), d.date.slice(0, 10)))
            }
            sakuraNear={(iso) => weatherRegionList.find((r) => r.dates.includes(iso)) ?? null}
            todayIdx={todayIdx}
            cities={stayCities}
            noStay={over ? undefined : noStay}
            outCities={outCities}
            areaNames={areaNames}
            onJump={(idx) => {
              const d = trip.days[idx];
              if (collapsed[d.id]) toggleCollapse(d.id);
              requestAnimationFrame(() => scrollToDay(dayRefs.current.get(d.id), "smooth"));
            }}
          />
        )}

        {/* Day 박스들 — singleDayIdx 면 그 Day 만 렌더 (Today 탭). */}
        <div
          ref={dayListRef}
          className="day-list space-y-3"
          data-settled={(settled && singleDayIdx === undefined) || undefined}
          // 끄는 동안엔 어느 날에나 놓을 수 있게 전부 그림
          data-dragging={!!dragging || undefined}
        >
          {trip.days.map((d, idx) => {
            if (singleDayIdx !== undefined && idx !== singleDayIdx) return null;
            const accent = DAY_ACCENTS[idx % DAY_ACCENTS.length];
            // 아직 안 그린 날의 높이 어림값 (접힘·빈 날 108, 한 곳에 약 75)
            const roughHeight = collapsed[d.id] || d.items.length === 0 ? 108 : 106 + d.items.length * 75;
            return (
              <div
                key={d.id}
                // scrollIntoView 시 스티키 헤더·탭·지도 아래에 오도록 (지도 높이는 화면 폭에 따라 다름)
                style={{ scrollMarginTop: "var(--day-scroll-margin)", containIntrinsicHeight: `auto ${roughHeight}px` }}
                data-far={(!allAtOnce && idx > nearUntil) || undefined}
                // 지도의 Day 칩을 누르면 trip-detail 이 이 표시로 찾아 스크롤
                data-day-idx={idx}
                ref={(el) => {
                  if (el) dayRefs.current.set(d.id, el);
                  else dayRefs.current.delete(d.id);
                }}
              >
                {/* 2주 이상 여행: 7일마다 주차 구분 — 30개 Day 사이에서 위치 감 잡기 */}
                {singleDayIdx === undefined && trip.days.length >= 14 && idx % 7 === 0 && (() => {
                  // 주 단위 접기/펼치기 — 지난 주를 한 번에 접어 한 달 일정을 짧게
                  const weekIds = trip.days.slice(idx, idx + 7).map((x) => x.id);
                  const weekCollapsed = weekIds.every((id) => collapsed[id]);
                  return (
                    <button
                      type="button"
                      onClick={() => setAllCollapsed(weekIds, !weekCollapsed)}
                      aria-expanded={!weekCollapsed}
                      aria-label={`WEEK ${idx / 7 + 1} ${weekCollapsed ? "펼치기" : "접기"}`}
                      className="pressable w-full flex items-center gap-2 mb-1 min-h-10 text-micro font-mono tracking-wider text-[var(--color-text-3)] hover:text-[var(--color-text-2)]"
                    >
                      <ChevronDown
                        aria-hidden
                        className={cn("w-3.5 h-3.5 shrink-0 transition-transform", weekCollapsed && "-rotate-90")}
                      />
                      <span className="shrink-0 whitespace-nowrap font-semibold">WEEK {idx / 7 + 1}</span>
                      <span className="min-w-0 truncate">
                        {/* 요일은 빼고 M.D 만 — 좁은 폰에서 한 줄에 들어가게 */}
                        {formatDayMarker(d.date).split(" ")[0]} – {formatDayMarker(trip.days[Math.min(idx + 6, trip.days.length - 1)].date).split(" ")[0]}
                      </span>
                      <span aria-hidden className="flex-1 h-px bg-[var(--color-line)]" />
                      {/* 주마다 얼마나 채웠는지 — 한 달 계획을 주 단위로 */}
                      {(() => {
                        const week = trip.days.slice(idx, idx + 7);
                        const n = week.reduce((a, x) => a + x.items.length, 0);
                        // 장소 없이 이름만 붙인 날
                        const named = week.filter((x) => x.title && x.items.length === 0).length;
                        // 예보 범위 안이면 맑은 날 수 — 야외·꽃구경 몰아 넣을 주
                        const sunny = week.filter((x) => isSunny(weather[x.date.slice(0, 10)])).length;
                        return (
                          <span className="shrink-0 whitespace-nowrap tabular-nums">
                            {[n > 0 && `${n}곳`, named > 0 && `이름만 ${named}일`].filter(Boolean).join(" · ") || "비어 있음"}
                            {sunny > 0 && ` · 맑음 ${sunny}`}
                          </span>
                        );
                      })()}
                    </button>
                  );
                })()}
                {!allDays && idx > nearUntil ? (
                  <div style={{ height: roughHeight }} className="rounded-[var(--radius-xl)] border border-[var(--color-line)]" />
                ) : (
                <DayBox
                  day={d}
                  tripTitle={trip.title}
                  timeZone={trip.timezone}
                  compactEmpty={trip.days.length >= 14}
                  dayNumber={idx + 1}
                  accent={accent}
                  isToday={idx === todayIdx}
                  past={over || idx < todayIdx}
                  holiday={(() => {
                    const on = (i: number) => (trip.days[i] ? holidayOn(trip.timezone, trip.days[i].date.slice(0, 10)) : null);
                    const h = on(idx);
                    if (h?.kind !== "season") return h;
                    // 봄방학처럼 2주 가까이 이어지는 시기는 첫날(과 오늘)에만 — 예전엔 12일 내내 같은 줄이 반복됐음
                    if (on(idx - 1)?.name === h.name && idx !== todayIdx) return null;
                    let end = idx;
                    while (on(end + 1)?.name === h.name) end++;
                    return end > idx ? { ...h, name: `${h.name} (${formatDayMarker(trip.days[end].date)}까지)` } : h;
                  })()}
                  sakuraFull={
                    trip.timezone === "Asia/Tokyo" &&
                    sakuraOn(d.date.slice(0, 10), weatherRegionList.find((r) => r.dates.includes(d.date.slice(0, 10))) ?? null)?.phase === "full"
                  }
                  {...(() => {
                    const m = moveInfo(trip, d.date.slice(0, 10));
                    return {
                      moveTo: m?.label,
                      // 지난 날의 경로는 볼 일이 없음
                      moveRoute:
                        !over && idx >= todayIdx && m?.from && m.to
                          ? `https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${m.from.lat},${m.from.lng}&destination=${m.to.lat},${m.to.lng}`
                          : undefined,
                    };
                  })()}
                  home={stayHomeOn(trip, d.date.slice(0, 10))}
                  // 묵는 도시 ↔ 그날 다녀오는 도시 (먼 당일치기는 아래 '○○ 당일치기' 줄이 이미 말해 줌)
                  city={
                    [stayCities?.[idx], !moveInfo(trip, d.date.slice(0, 10)) && outCities[idx]].filter(Boolean).join(" ↔ ") || undefined
                  }
                  // 지난 날은 '교통편 예약 없음' 경고를 안 띄움 (이미 다녀온 이동)
                  moveBooked={over || idx < todayIdx || bookingEventsOn(trip.bookings, d.date.slice(0, 10)).some((e) => e.booking.kind === "transport" || e.booking.kind === "flight")}
                  isCollapsed={!!collapsed[d.id]}
                  onToggleCollapse={toggleCollapse}
                  placeById={placeById}
                  now={now ?? null}
                  weather={weather[d.date.slice(0, 10)]}
                  swapWithId={sunnySwap.get(d.id)?.id}
                  swapWithN={sunnySwap.get(d.id)?.n}
                  onSwapDays={swapDays}
                  // 하루 통째로 다루기 — 지난 날·끝난 여행은 기록이라 빼고
                  onEditTitle={onEditTitle}
                  onPickSwap={!over && idx >= todayIdx ? setSwapFrom : undefined}
                  onShift={!over && idx >= todayIdx && idx < trip.days.length - 1 ? shiftFrom : undefined}
                  onFillTimes={!over && idx >= todayIdx ? fillTimes : undefined}
                  onDelay={idx === todayIdx ? delayToday : undefined}
                  gapPlaces={!over && idx >= todayIdx ? unassignedPlaces : undefined}
                  selectedPlaceId={selectedPlaceId}
                  onRegisterRowRef={onRegisterRowRef}
                  onFocusMap={onFocusMap}
                  onEditItem={onEditItem}
                  onDeletePlace={deleteFromRow}
                  onAddPlace={onAddPlace}
                  recordMode={recordMode}
                  onToggleVisited={onToggleVisited}
                  onAllVisited={onAllVisited}
                  onSetRating={onSetRating}
                  onOptimize={singleDayIdx === undefined ? optimizeDay : undefined}
                  onSortByTime={sortDayByTime}
                  onFitTime={fitTime}
                  bookings={trip.bookings}
                  // Today 는 예약 카드가 따로 위에 있음
                  hideBookingChips={singleDayIdx !== undefined}
                  // Today 탭은 오늘이 비었을 때만 — 한 달 살기의 '오늘 뭐 하지?' 에 모아 둔 곳에서 바로 고르기
                  unassignedPlaces={singleDayIdx === undefined || d.items.length === 0 ? unassignedPlaces : undefined}
                  onAssignPlace={assignToDay}
                  onPickSpots={!over && idx >= todayIdx ? pickSpots : undefined}
                  tripId={trip.id}
                  spent={singleDayIdx === undefined ? spentByDate.get(d.date.slice(0, 10)) : undefined}
                />
                )}
              </div>
            );
          })}
        </div>

        {/* 날짜 미정으로 장소 모으기 (README "수집 → 일자별 배치") — 나중에 Day 로 보내기. */}
        {singleDayIdx === undefined && (
          <button
            type="button"
            onClick={() => {
              primeKeyboard();
              setCreateDialog({ open: true, dayId: null });
            }}
            className="pressable mt-3 w-full py-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line)] text-caption text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:border-[var(--color-line-2)] transition-colors"
          >
            + 날짜 미정으로 장소 모아두기
          </button>
        )}

        <DragOverlay dropAnimation={DROP_ANIMATION}>
          {dragging && (
            <DragPreview
              src={dragging}
              placeById={placeById}
              itemIndex={itemIndex}
            />
          )}
        </DragOverlay>
      </DndContext>

      <PlaceDialog
        tripId={trip.id}
        open={createDialog.open}
        onOpenChange={(v) => setCreateDialog(v ? createDialog : { open: false })}
        // 닫혀있을 땐 Day 0 placeholder — 실제 open 시엔 createDialog.dayId 사용.
        dayId={createDialog.open ? createDialog.dayId : (trip.days[0]?.id ?? 0)}
      />

      <SpreadSheet
        open={spreadOpen}
        onOpenChange={setSpreadOpen}
        trip={trip}
        places={spreadable}
        from={todayIdx + 1}
        weather={weather}
        onApply={assignMany}
      />

      <CitySpotsSheet trip={trip} open={spotsOpen} onClose={() => setSpotsOpen(null)} onAssign={assignMany} />
      <OutlineSheet trip={trip} open={outline} onClose={() => setOutline(null)} from={over ? 0 : Math.max(0, todayIdx)} />

      <DaySwapSheet
        dayId={swapFrom}
        onOpenChange={(v) => !v && setSwapFrom(null)}
        days={trip.days}
        from={Math.max(0, todayIdx)}
        placeById={placeById}
        weather={weather}
        bookings={trip.bookings}
        fits={reachable}
        onSwap={swapDays}
      />

      <DayItemDialog
        reach={reach}
        japan={trip.timezone === "Asia/Tokyo"}
        tripId={trip.id}
        open={itemDialog.open}
        onOpenChange={(v) => setItemDialog(v ? itemDialog : { open: false })}
        item={
          itemDialog.open
            ? (trip.days
                .flatMap((d) => d.items)
                .find((it) => isSame(it.id, itemDialog.itemId)) ?? null)
            : null
        }
        place={
          itemDialog.open
            ? dialogPlace
            : null
        }
        days={trip.days}
        suggestedStart={itemDialog.open ? suggestedStartFor(savedItemId(itemDialog.itemId) ?? itemDialog.itemId) : null}
        reservedAt={(() => {
          if (!itemDialog.open) return null;
          const day = trip.days.find((d) => d.items.some((it) => isSame(it.id, itemDialog.itemId)));
          const p = dialogPlace;
          if (!day || !p) return null;
          return (
            bookingEventsOn(trip.bookings, day.date.slice(0, 10)).find(
              (e) => e.booking.kind === "activity" && reservedFor([e.booking], [p.name, p.alias]),
            )?.time ?? null
          );
        })()}
        onMoveToDay={moveItemToDay}
        onRemoveFromDay={removeFromDay}
        onAddToDay={(placeId, dayId, start, dur) => assignToDay(placeId, dayId, start, undefined, { durationMin: dur, quiet: true })}
      />
    </>
  );
});
