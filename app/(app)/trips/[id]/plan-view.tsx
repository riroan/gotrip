"use client";

// Plan 뷰 코디네이터: DndContext 셋업 + 드래그 종료 시 layout reconcile +
// 자동 스크롤 + 스크롤 스파이 + 다이얼로그 트리거. 시각/순수 로직은 형제 파일들로 분리:
//   - plan-view-helpers.ts          (parseDraggable / parseOver / 시간 상태 / 색 / 상수)
//   - plan-view-day-box.tsx         (Day 박스 + droppable)
//   - plan-view-day-item-row.tsx    (item row + draggable + grip / drag preview)
//   - lib/hooks/use-plan-view-state (드래그 힌트 + Day 접기/펼치기 영속 상태)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  tripKey,
  useLayoutMutation,
  useDeletePlaceWithUndo,
  useRemoveDayItem,
  useUpdateDayItem,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import {
  usePlanHint,
  useDayCollapse,
} from "@/lib/hooks/use-plan-view-state";
import type { TripLayout, DayItemLayout } from "@/lib/schemas/layout";
import { PlaceDialog } from "./place-dialog";
import { DayItemDialog } from "./day-item-dialog";
import {
  DAY_ACCENTS,
  DROP_ANIMATION,
  findOriginalItem,
  makeParseOver,
  parseDraggable,
  type DragSource,
} from "./plan-view-helpers";
import { DayBox } from "./plan-view-day-box";
import { UnassignedPlaces } from "./unassigned-places";
import { useToast } from "@/lib/toast";
import { optimizeRoute, routeLengthKm } from "@/lib/route-order";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";
import { sortByTime, suggestStartTime } from "@/lib/time-order";
import { haptic } from "@/lib/haptic";
import { useDayWeather } from "@/lib/hooks/use-weather";
import { DragPreview, GripIcon } from "./plan-view-day-item-row";

type Props = {
  trip: TripDetail;
  todayIdx: number;
  // 외부(Map → Plan 전환 등)에서 set 된 강조 대상 placeId. hover 로는 이제 변경되지 않음.
  selectedPlaceId: number | null;
  onFocusMap: (placeId: number) => void;
  // 스크롤 스파이 — 현재 화면 상단에 가장 가까운 Day index 를 부모에 전달
  // (sticky 지도 strip 동기화용).
  onActiveDayChange?: (dayIdx: number) => void;
  // Today 탭에서 사용: 단일 Day 만 렌더 (다른 Day 안 그림).
  // undefined 면 모든 Day 렌더 (Plan 탭 기본).
  singleDayIdx?: number;
  // Today 탭에서 사용: 현재 시각 기준으로 item 시각 상태 계산 (past/now/upcoming).
  // undefined 면 시각 상태 적용 안 함 (Plan 탭 기본).
  now?: Date | null;
  // 여행 기록 v2 — Today 탭이 true 로 넘김. DayItemRow 의 visited/rating 인터랙션 활성.
  recordMode?: boolean;
};

export function PlanView({
  trip,
  todayIdx,
  selectedPlaceId,
  onFocusMap,
  onActiveDayChange,
  singleDayIdx,
  now,
  recordMode,
}: Props) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const deletePlaceWithUndo = useDeletePlaceWithUndo(trip.id);
  const updateDayItemMut = useUpdateDayItem(trip.id);

  const [dragging, setDragging] = useState<DragSource | null>(null);
  const [createDialog, setCreateDialog] = useState<
    // dayId null = 날짜 미정으로 추가
    { open: false } | { open: true; dayId: number | null }
  >({ open: false });
  const [itemDialog, setItemDialog] = useState<
    { open: false } | { open: true; itemId: number; placeId: number }
  >({ open: false });

  const { hintOpen, dismissHint } = usePlanHint();
  const { collapsed, toggleCollapse, setAllCollapsed } = useDayCollapse(trip.id);
  const allCollapsed = trip.days.length > 0 && trip.days.every((d) => collapsed[d.id]);

  // 선택된 항목이 바뀌면 해당 요소로 스크롤
  const rowRefs = useRef<Map<number, HTMLLIElement | null>>(new Map());
  useEffect(() => {
    if (selectedPlaceId == null) return;
    const el = rowRefs.current.get(selectedPlaceId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedPlaceId]);

  // 여행 중 Plan 탭을 열면 오늘 Day 로 스크롤 (3일차부터 매번 내려야 하던 불편).
  // 마운트 1회만 — 이후 사용자의 스크롤을 빼앗지 않음. 첫 Day 면 이미 위라 생략.
  const scrolledToToday = useRef(false);
  useEffect(() => {
    if (scrolledToToday.current || singleDayIdx !== undefined || todayIdx <= 0) return;
    scrolledToToday.current = true;
    const day = trip.days[todayIdx];
    const el = day ? dayRefs.current.get(day.id) : null;
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      // 스티키 영역(탭 44 + 지도 220 + 토글 22 = 286) 아래의 가시 영역과
      // 가장 많이 겹치는 Day 를 활성으로. "트리거 라인 통과" 방식보다 직관적 —
      // 사용자가 보고 있는 Day 가 곧 활성 Day.
      const stickyBottom = 286;
      const vh = window.innerHeight;
      let bestIdx = 0;
      let bestOverlap = -Infinity;
      trip.days.forEach((d, idx) => {
        const el = dayRefs.current.get(d.id);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const overlap = Math.min(r.bottom, vh) - Math.max(r.top, stickyBottom);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestIdx = idx;
        }
      });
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

  const placeById = useMemo(() => {
    const m = new Map<number, TripDetail["places"][number]>();
    for (const p of trip.places) m.set(p.id, p);
    return m;
  }, [trip.places]);
  // Day 헤더 날씨 (예보 범위 안의 날짜만 채워짐)
  const weather = useDayWeather(
    trip.places,
    trip.days[0]?.date.slice(0, 10),
    trip.days[trip.days.length - 1]?.date.slice(0, 10),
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

  // 여행 기록 v2 — recordMode (Today 탭) 일 때만 호출됨.
  // visited 토글: 현재 visitedAt 값 보고 null ↔ now ISO 문자열 swap.
  const onToggleVisited = useCallback(
    (itemId: number) => {
      const item = trip.days
        .flatMap((d) => d.items)
        .find((it) => it.id === itemId);
      if (!item) return;
      haptic();
      updateDayItemMut.mutate({
        id: itemId,
        visitedAt: item.visitedAt == null ? new Date().toISOString() : null,
      });
    },
    [trip, updateDayItemMut],
  );
  // 편집 시트의 "다른 날로 옮기기" — 해당 Day 끝으로 이동 (드래그가 힘든 긴 목록용).
  const { show } = useToast();

  // 지정한 Day 들의 항목 배열을 스냅샷 시점으로 되돌림 (되돌리기용) — 현재 캐시의 최신 항목 값 유지.
  const restoreDays = useCallback(
    (snapshot: TripDetail["days"]) => {
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      const next = structuredClone(cur) as TripDetail;
      const latest = new Map(next.days.flatMap((d) => d.items).map((it) => [it.id, it]));
      for (const snap of snapshot) {
        const d = next.days.find((x) => x.id === snap.id);
        if (!d) continue;
        d.items = snap.items.map((it, i) => ({ ...(latest.get(it.id) ?? it), order: i }));
      }
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
    },
    [trip, qc, layoutMut],
  );

  // 편집 시트의 "다른 날로 옮기기" — 해당 Day 끝으로 이동 (드래그가 힘든 긴 목록용) + 되돌리기.
  const moveItemToDay = useCallback(
    (itemId: number, dayId: number) => {
      const next = structuredClone(trip) as TripDetail;
      const from = next.days.find((d) => d.items.some((it) => it.id === itemId));
      const to = next.days.find((d) => d.id === dayId);
      if (!from || !to || from.id === to.id) return;
      const snapshot = trip.days.filter((d) => d.id === from.id || d.id === to.id);
      const item = from.items.find((it) => it.id === itemId)!;
      from.items = from.items.filter((it) => it.id !== itemId);
      from.items.forEach((it, i) => (it.order = i));
      to.items.push({ ...item, order: to.items.length });
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
      const toIdx = next.days.findIndex((d) => d.id === dayId);
      show({
        variant: "success",
        title: `Day ${toIdx + 1} 로 옮겼어`,
        action: { label: "되돌리기", onClick: () => restoreDays(snapshot) },
      });
    },
    [trip, qc, layoutMut, show, restoreDays],
  );

  // "일정에서 빼기" — 바로 숨기고 되돌리기 토스트, 닫힐 때 서버 삭제 (다른 삭제와 같은 패턴).
  const removeDayItemMut = useRemoveDayItem(trip.id);
  const removeMutate = removeDayItemMut.mutate;
  const removeFromDay = useCallback(
    (itemId: number) => {
      const day = trip.days.find((d) => d.items.some((it) => it.id === itemId));
      if (!day) return;
      const snapshot = [day];
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      qc.setQueryData<TripDetail>(tripKey(trip.id), {
        ...cur,
        days: cur.days.map((d) => ({ ...d, items: d.items.filter((it) => it.id !== itemId) })),
      });
      let undone = false;
      show({
        variant: "info",
        title: "일정에서 뺐어 (날짜 미정으로)",
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            const c = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
            qc.setQueryData<TripDetail>(tripKey(trip.id), {
              ...c,
              days: c.days.map((d) => (d.id === day.id ? { ...d, items: snapshot[0].items } : d)),
            });
          },
        },
        onClose: () => {
          if (!undone) removeMutate(itemId);
        },
      });
    },
    [trip, qc, show, removeMutate],
  );

  // Day 의 항목 순서를 통째로 교체 (현재 캐시 기준, 그 사이 바뀐 항목은 유지) + 서버 반영.
  const reorderDay = useCallback(
    (dayId: number, items: TripDetail["days"][number]["items"]) => {
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      const next = structuredClone(cur) as TripDetail;
      const d = next.days.find((x) => x.id === dayId);
      if (!d) return;
      const byId = new Map(d.items.map((it) => [it.id, it]));
      d.items = items
        .map((it) => byId.get(it.id))
        .filter((it): it is NonNullable<typeof it> => !!it)
        .map((it, i) => ({ ...it, order: i }));
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
    },
    [trip, qc, layoutMut],
  );

  // 하루 동선 정리 (Wanderlog "Optimize route") — 첫 장소 고정, 가까운 순 + 2-opt.
  // 시간이 정해진 일정이 있으면 순서가 시간과 어긋날 수 있어 토스트로 알리고, 되돌리기 제공.
  const optimizeDay = useCallback(
    (dayId: number) => {
      const day = trip.days.find((d) => d.id === dayId);
      if (!day) return;
      const pos = (it: TripDetail["days"][number]["items"][number]) => {
        const p = placeById.get(it.placeId);
        return { lat: p?.lat ?? null, lng: p?.lng ?? null };
      };
      const beforeKm = routeLengthKm(day.items, pos);
      const ordered = optimizeRoute(day.items, pos);
      const afterKm = routeLengthKm(ordered, pos);
      if (beforeKm - afterKm < Math.max(0.05, beforeKm * 0.03)) {
        show({ variant: "info", title: "이미 효율적인 순서야", description: `총 ${formatKm(beforeKm)}` });
        return;
      }
      const apply = (items: typeof day.items) => reorderDay(dayId, items);
      const original = day.items;
      apply(ordered);
      const timed = day.items.some((it) => it.startTime);
      show({
        variant: "success",
        title: `동선 정리 · ${formatKm(beforeKm)} → ${formatKm(afterKm)}`,
        description: timed ? "시간이 정해진 일정은 순서와 맞는지 확인해줘" : undefined,
        duration: 6000,
        action: { label: "되돌리기", onClick: () => apply(original) },
      });
    },
    [trip, placeById, reorderDay, show],
  );

  // 시간 순서가 뒤바뀐 Day → 시간 있는 항목만 시각순으로 (시간 없는 항목은 제자리) + 되돌리기.
  const sortDayByTime = useCallback(
    (dayId: number) => {
      const day = trip.days.find((d) => d.id === dayId);
      if (!day) return;
      const original = day.items;
      reorderDay(dayId, sortByTime(day.items));
      show({
        variant: "success",
        title: "시간순으로 정렬했어",
        action: { label: "되돌리기", onClick: () => reorderDay(dayId, original) },
      });
    },
    [trip, reorderDay, show],
  );

  // 편집 시트의 시작 시각 제안: 같은 Day 직전 일정 끝 + 이동(도보) 시간.
  const suggestedStartFor = (itemId: number): string | null => {
    for (const d of trip.days) {
      const i = d.items.findIndex((it) => it.id === itemId);
      if (i <= 0) continue;
      const prev = d.items[i - 1];
      const a = placeById.get(prev.placeId);
      const b = placeById.get(d.items[i].placeId);
      const km = a && b ? haversineKm(a, b) : null;
      return suggestStartTime(prev, km != null ? walkMinutes(km) : null);
    }
    return null;
  };

  // 어느 Day 에도 배치되지 않은 장소들.
  const unassignedPlaces = useMemo(() => {
    const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
    return trip.places.filter((p) => !assigned.has(p.id));
  }, [trip]);
  // 배치 안 된 장소를 해당 Day 끝으로 — 장소 추가 흐름과 같은 layout 패치(새 DayItem 생성).
  const assignToDay = useCallback(
    (placeId: number, dayId: number) => {
      const next = structuredClone(trip) as TripDetail;
      const day = next.days.find((d) => d.id === dayId);
      if (!day) return;
      day.items.push({
        id: -Date.now(), // 서버 응답 후 invalidate 로 실제 id 로 교체
        placeId,
        order: day.items.length,
        startTime: null,
        durationMin: null,
        memo: null,
        visitedAt: null,
        rating: null,
      });
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
    },
    [trip, qc, layoutMut],
  );

  // 별점 set — visited 가 아니면 자동 visited 처리도 같이 (UI 상 별점 자체가 visited 일 때만 노출됨)
  const onSetRating = useCallback(
    (itemId: number, rating: number | null) => {
      haptic();
      updateDayItemMut.mutate({ id: itemId, rating });
    },
    [updateDayItemMut],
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
        <AnimatePresence>
          {hintOpen && singleDayIdx === undefined && (
            <motion.div
              key="hint"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="mb-5 rounded-[var(--radius-lg)] bg-[color-mix(in_oklab,var(--color-cyan)_8%,var(--color-surface))] border border-[color-mix(in_oklab,var(--color-cyan)_30%,var(--color-line))] px-4 py-3 flex items-start gap-3"
            >
              <GripIcon className="w-5 h-5 text-[var(--color-cyan)] shrink-0 mt-0.5" />
              <div className="flex-1 text-[var(--text-body-s)] leading-snug">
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
            onAssign={assignToDay}
            onDelete={deletePlace}
          />
        )}

        {/* 긴 여행(4일 이상)에서 Day 전체 접기/펼치기 */}
        {singleDayIdx === undefined && trip.days.length >= 4 && (
          <div className="flex justify-end -mt-1 mb-2">
            <button
              type="button"
              onClick={() => setAllCollapsed(trip.days.map((d) => d.id), !allCollapsed)}
              className="pressable tap-target text-[var(--text-micro)] text-[var(--color-text-3)] hover:text-[var(--color-text)] px-1"
            >
              {allCollapsed ? "모두 펼치기" : "모두 접기"}
            </button>
          </div>
        )}

        {/* Day 박스들 — singleDayIdx 면 그 Day 만 렌더 (Today 탭). */}
        <div className="space-y-3">
          {trip.days.map((d, idx) => {
            if (singleDayIdx !== undefined && idx !== singleDayIdx) return null;
            const accent = DAY_ACCENTS[idx % DAY_ACCENTS.length];
            return (
              <div
                key={d.id}
                // scrollIntoView 시 스티키 헤더·탭·지도(약 290px) 아래에 오도록
                style={{ scrollMarginTop: 300 }}
                ref={(el) => {
                  if (el) dayRefs.current.set(d.id, el);
                  else dayRefs.current.delete(d.id);
                }}
              >
                <DayBox
                  day={d}
                  dayNumber={idx + 1}
                  accent={accent}
                  isToday={idx === todayIdx}
                  isCollapsed={!!collapsed[d.id]}
                  onToggleCollapse={toggleCollapse}
                  placeById={placeById}
                  now={now ?? null}
                  weather={weather[d.date.slice(0, 10)]}
                  selectedPlaceId={selectedPlaceId}
                  onRegisterRowRef={onRegisterRowRef}
                  onFocusMap={onFocusMap}
                  onEditItem={onEditItem}
                  onDeletePlace={deletePlace}
                  onAddPlace={onAddPlace}
                  recordMode={recordMode}
                  onToggleVisited={onToggleVisited}
                  onSetRating={onSetRating}
                  onOptimize={singleDayIdx === undefined ? optimizeDay : undefined}
                  onSortByTime={sortDayByTime}
                  bookings={singleDayIdx === undefined ? trip.bookings : undefined}
                  unassignedPlaces={singleDayIdx === undefined ? unassignedPlaces : undefined}
                  onAssignPlace={assignToDay}
                  tripId={trip.id}
                />
              </div>
            );
          })}
        </div>

        {/* 날짜 미정으로 장소 모으기 (README "수집 → 일자별 배치") — 나중에 Day 로 보내기. */}
        {singleDayIdx === undefined && (
          <button
            type="button"
            onClick={() => setCreateDialog({ open: true, dayId: null })}
            className="pressable mt-3 w-full py-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line)] text-[var(--text-caption)] text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:border-[var(--color-line-2)] transition-colors"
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

      <DayItemDialog
        tripId={trip.id}
        open={itemDialog.open}
        onOpenChange={(v) => setItemDialog(v ? itemDialog : { open: false })}
        item={
          itemDialog.open
            ? (trip.days
                .flatMap((d) => d.items)
                .find((it) => it.id === itemDialog.itemId) ?? null)
            : null
        }
        place={
          itemDialog.open
            ? (placeById.get(itemDialog.placeId) ?? null)
            : null
        }
        days={trip.days}
        suggestedStart={itemDialog.open ? suggestedStartFor(itemDialog.itemId) : null}
        onMoveToDay={moveItemToDay}
        onRemoveFromDay={removeFromDay}
      />
    </>
  );
}

// 캐시의 trip 상태 → layout API 페이로드 (음수 id = 아직 서버에 없는 낙관적 항목 → 생성).
function toLayout(trip: TripDetail): TripLayout {
  return {
    days: trip.days.map((d) => ({
      dayId: d.id,
      items: d.items.map<DayItemLayout>((it) => ({
        id: it.id > 0 ? it.id : undefined,
        placeId: it.placeId,
        startTime: it.startTime,
        durationMin: it.durationMin,
        memo: it.memo,
      })),
    })),
  };
}
