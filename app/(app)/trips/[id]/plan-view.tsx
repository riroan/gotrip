"use client";

// Plan 뷰: Day 벤토 박스 + 드래그앤드롭 + UX 폴리싱
// - 드래그 힌트 배너 (최초 1회, localStorage 해제)
// - Day 접기/펼치기 (localStorage 기억)
// - 오늘 Day 하이라이트 (Trip.timezone 기준)
// - DayItemRow 메모/소요시간 인디케이터
// - Plan↔Map 양방향 선택 동기화
// - dnd-kit KeyboardSensor (접근성)
// - 각 Day 하단 "+ 장소 추가" 버튼 → PlaceDialog (해당 Day target)
// - 드래그: Day 간 이동 + Day 내 reorder. 후보지/풀 개념 없음.
import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  useDroppable,
  useDraggable,
  DragOverlay,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  tripKey,
  useLayoutMutation,
  useDeletePlace,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import type { TripLayout, DayItemLayout } from "@/lib/schemas/layout";
import { cn } from "@/lib/utils";
import { PlaceDialog } from "./place-dialog";
import { DayItemDialog } from "./day-item-dialog";
import { SwipeRow, useConfirm } from "@/components/ui";

type Category = "food" | "sight" | "cafe" | "stay" | "etc" | null;
const catColor = (c: Category): string => {
  switch (c) {
    case "food":
      return "var(--color-food)";
    case "sight":
      return "var(--color-sight)";
    case "cafe":
      return "var(--color-cafe)";
    case "stay":
      return "var(--color-stay)";
    default:
      return "var(--color-text-3)";
  }
};

const DAY_ACCENTS = [
  "var(--color-cyan)",
  "var(--color-violet)",
  "var(--color-amber)",
];

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// Today 탭 전용: item 의 시간 상태 (past / now / upcoming).
// startTime 없으면 upcoming 기본 (review issue 4 답변 A — minimal).
// 자정 넘는 일정은 end 를 23:59 로 cap (다음 Day 로 안 흘러가게).
type ItemTimeState = "past" | "now" | "upcoming";
function computeItemTimeState(
  startTime: string | null,
  durationMin: number | null,
  dayDateISO: string,
  now: Date,
): ItemTimeState {
  if (!startTime) return "upcoming";
  const ymd = dayDateISO.slice(0, 10);
  const start = new Date(`${ymd}T${startTime}:00`);
  if (Number.isNaN(start.getTime())) return "upcoming";
  const dur = durationMin ?? 60;
  let end = new Date(start.getTime() + dur * 60_000);
  if (start.getDate() !== end.getDate()) {
    end = new Date(start);
    end.setHours(23, 59, 59, 999);
  }
  if (now >= end) return "past";
  if (now >= start) return "now";
  return "upcoming";
}

// ---- 드래그 식별자 규칙 ----
// Drag source: DayItem 만 (후보지 풀 개념 없음).
// Drop target: 다른 Day 또는 같은 Day 내 다른 item 앞 (reorder).
type DragSource = { itemId: number; fromDayId: number };

function parseDraggable(id: string | number): DragSource | null {
  const s = String(id);
  if (s.startsWith("item-")) {
    const itemId = Number(s.slice(5));
    return { itemId, fromDayId: 0 };
  }
  return null;
}

type DropTarget =
  | { kind: "day"; dayId: number }
  | { kind: "itemBefore"; itemId: number; dayId: number };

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
};

const DRAG_HINT_KEY = "gotrip-drag-hint-seen-v1";
const COLLAPSE_KEY = (tripId: number) => `gotrip-day-collapse-${tripId}`;

export function PlanView({
  trip,
  todayIdx,
  selectedPlaceId,
  onFocusMap,
  onActiveDayChange,
  singleDayIdx,
  now,
}: Props) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const deletePlaceMut = useDeletePlace(trip.id);
  const confirm = useConfirm();

  const [dragging, setDragging] = useState<DragSource | null>(null);
  const [createDialog, setCreateDialog] = useState<
    { open: false } | { open: true; dayId: number }
  >({ open: false });
  const [itemDialog, setItemDialog] = useState<
    | { open: false }
    | { open: true; itemId: number; placeId: number }
  >({ open: false });

  // 드래그 힌트 (1회)
  const [hintOpen, setHintOpen] = useState(false);
  useEffect(() => {
    try {
      const seen = localStorage.getItem(DRAG_HINT_KEY);
      if (!seen) setHintOpen(true);
    } catch {
      // 프라이빗 모드 등 실패해도 UI 정상
    }
  }, []);
  const dismissHint = useCallback(() => {
    setHintOpen(false);
    try {
      localStorage.setItem(DRAG_HINT_KEY, "1");
    } catch {
      /* noop */
    }
  }, []);

  // Day 접기 상태 (id → collapsed)
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  useEffect(() => {
    try {
      const raw = localStorage.getItem(COLLAPSE_KEY(trip.id));
      if (raw) setCollapsed(JSON.parse(raw));
    } catch {
      /* noop */
    }
  }, [trip.id]);
  const toggleCollapse = useCallback(
    (dayId: number) => {
      setCollapsed((cur) => {
        const next = { ...cur, [dayId]: !cur[dayId] };
        try {
          localStorage.setItem(COLLAPSE_KEY(trip.id), JSON.stringify(next));
        } catch {
          /* noop */
        }
        return next;
      });
    },
    [trip.id],
  );

  // 선택된 항목이 바뀌면 해당 요소로 스크롤
  const rowRefs = useRef<Map<number, HTMLLIElement | null>>(new Map());
  useEffect(() => {
    if (selectedPlaceId == null) return;
    const el = rowRefs.current.get(selectedPlaceId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedPlaceId]);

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
      activationConstraint: { delay: 180, tolerance: 12 },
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

  function onDragStart(e: DragStartEvent) {
    const src = parseDraggable(e.active.id);
    if (src) {
      const idx = itemIndex.get(src.itemId);
      if (idx) src.fromDayId = idx.dayId;
    }
    setDragging(src);
    // 모바일 long-press(180ms) 활성 시 햅틱 신호 — "드래그 시작됨" 인지 향상.
    // iOS Safari 미지원이지만 Android/Chrome 에선 즉각 피드백.
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        /* 일부 브라우저는 user activation 정책 위반 시 throw — 무시. */
      }
    }
  }

  function parseOver(id: string | number | undefined): DropTarget | null {
    if (id == null) return null;
    const s = String(id);
    if (s.startsWith("day-")) return { kind: "day", dayId: Number(s.slice(4)) };
    if (s.startsWith("item-")) {
      const itemId = Number(s.slice(5));
      const idx = itemIndex.get(itemId);
      if (idx) return { kind: "itemBefore", itemId, dayId: idx.dayId };
    }
    return null;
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

    const layout: TripLayout = {
      days: next.days.map((d) => ({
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
    layoutMut.mutate(layout);
  }

  // ---- swipe-to-delete 핸들러 ----
  // Day item swipe → Place 자체 삭제 (파괴적, danger confirm). 후보풀 개념이 없으므로
  // Day 에서 빼는 비파괴 동작은 의미가 없음 → swipe 는 곧 destructive delete.
  async function deletePlace(placeId: number, placeName: string) {
    const ok = await confirm({
      title: "이 장소를 삭제할까?",
      description: `"${placeName}" — Day 배치도 모두 사라져. 되돌릴 수 없음.`,
      confirmLabel: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    deletePlaceMut.mutate(placeId);
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        {/* 드래그 힌트 배너 */}
        <AnimatePresence>
          {hintOpen && (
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

        {/* Day 박스들 — singleDayIdx 면 그 Day 만 렌더 (Today 탭). */}
        <div className="space-y-3">
          {trip.days.map((d, idx) => {
            if (singleDayIdx !== undefined && idx !== singleDayIdx) return null;
            const accent = DAY_ACCENTS[idx % DAY_ACCENTS.length];
            return (
              <div
                key={d.id}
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
                onToggleCollapse={() => toggleCollapse(d.id)}
                placeById={placeById}
                now={now ?? null}
                selectedPlaceId={selectedPlaceId}
                rowRefs={rowRefs}
                onFocusMap={onFocusMap}
                onEditItem={(itemId, placeId) =>
                  setItemDialog({ open: true, itemId, placeId })
                }
                onDeletePlace={deletePlace}
                onAddPlace={(dayId) =>
                  setCreateDialog({ open: true, dayId })
                }
              />
              </div>
            );
          })}
        </div>

        <DragOverlay
          dropAnimation={{
            duration: 180,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
          }}
        >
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
      />
    </>
  );
}

function findOriginalItem(trip: TripDetail, itemId: number) {
  for (const d of trip.days) {
    for (const it of d.items) if (it.id === itemId) return it;
  }
  return null;
}

// ---- 6점 grip 핸들 아이콘 ----
// 2 columns × 3 rows. drag handle 시각 단서. Notion/Linear 패턴.
function GripIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden>
      <circle cx="6" cy="3.5" r="1.25" />
      <circle cx="10" cy="3.5" r="1.25" />
      <circle cx="6" cy="8" r="1.25" />
      <circle cx="10" cy="8" r="1.25" />
      <circle cx="6" cy="12.5" r="1.25" />
      <circle cx="10" cy="12.5" r="1.25" />
    </svg>
  );
}

// ---- Day 박스 ----

function DayBox({
  day,
  dayNumber,
  accent,
  isToday,
  isCollapsed,
  onToggleCollapse,
  placeById,
  selectedPlaceId,
  rowRefs,
  onFocusMap,
  onEditItem,
  onDeletePlace,
  onAddPlace,
  now,
}: {
  day: TripDetail["days"][number];
  dayNumber: number;
  accent: string;
  isToday: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  placeById: Map<number, TripDetail["places"][number]>;
  selectedPlaceId: number | null;
  rowRefs: React.MutableRefObject<Map<number, HTMLLIElement | null>>;
  onFocusMap: (placeId: number) => void;
  onEditItem: (itemId: number, placeId: number) => void;
  onDeletePlace: (placeId: number, placeName: string) => void;
  onAddPlace: (dayId: number) => void;
  now: Date | null;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `day-${day.id}` });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "rounded-[var(--radius-xl)] border p-3 transition-[background-color,border-color,box-shadow] duration-200",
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
      <header className="flex items-baseline justify-between px-1 pb-2.5">
        <button
          type="button"
          onClick={onToggleCollapse}
          // tap-target: Day 헤더 인라인 내용은 baseline 정렬이라 시각 사이즈가 작음 → 모바일 hit area 보장.
          className="tap-target flex items-baseline gap-2.5 text-left flex-1 min-w-0 py-1"
          aria-expanded={!isCollapsed}
          aria-label={`Day ${dayNumber} ${isCollapsed ? "펼치기" : "접기"}`}
        >
          <span
            className={cn(
              "font-mono text-[var(--text-caption)] tracking-[0.14em] font-bold transition-transform",
              isCollapsed ? "-rotate-90" : "rotate-0",
            )}
            style={{ color: accent }}
          >
            ▼
          </span>
          <span
            className="font-mono text-[var(--text-caption)] tracking-[0.14em] font-bold"
            style={{ color: accent }}
          >
            DAY {String(dayNumber).padStart(2, "0")}
          </span>
          <span className="text-[var(--text-body-s)] text-[var(--color-text-2)]">
            {dayMarker(day.date)}
          </span>
          {isToday && (
            <span className="font-mono text-[var(--text-micro)] tracking-wider font-bold px-1.5 py-0.5 rounded bg-[var(--color-cyan)] text-[var(--color-app)]">
              TODAY
            </span>
          )}
        </button>
        <span className="text-[var(--text-micro)] font-mono text-[var(--color-text-4)] tracking-wider tabular-nums shrink-0 ml-3">
          {day.items.length} Places
        </span>
      </header>

      {!isCollapsed && (
        <>
          {day.items.length > 0 && (
            <ul className="space-y-1.5">
              {day.items.map((it, i) => {
                const place = placeById.get(it.placeId);
                if (!place) return null;
                const timeState =
                  now && isToday
                    ? computeItemTimeState(
                        it.startTime,
                        it.durationMin,
                        day.date,
                        now,
                      )
                    : undefined;
                return (
                  <DayItemRow
                    key={it.id}
                    item={it}
                    index={i}
                    accent={accent}
                    place={place}
                    selected={selectedPlaceId === place.id}
                    timeState={timeState}
                    onRegisterRef={(el) => {
                      if (el) rowRefs.current.set(place.id, el);
                      else rowRefs.current.delete(place.id);
                    }}
                    onEdit={() => onEditItem(it.id, place.id)}
                    onFocusMap={() => onFocusMap(place.id)}
                    onDelete={() => onDeletePlace(place.id, place.name)}
                  />
                );
              })}
            </ul>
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
              day.items.length === 0
                ? "py-6 text-[var(--text-body-s)]"
                : "py-2.5 mt-1.5 text-[var(--text-caption)]",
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
        </>
      )}
    </section>
  );
}

// ---- Day 내 아이템 ----

function DayItemRow({
  item,
  index,
  accent,
  place,
  selected,
  timeState,
  onRegisterRef,
  onEdit,
  onFocusMap,
  onDelete,
}: {
  item: TripDetail["days"][number]["items"][number];
  index: number;
  accent: string;
  place: TripDetail["places"][number];
  selected: boolean;
  // Today 탭: 시간 기반 상태. undefined = 적용 안 함 (Plan 탭 기본 노말).
  timeState?: ItemTimeState;
  onRegisterRef: (el: HTMLLIElement | null) => void;
  onEdit: () => void;
  onFocusMap: () => void;
  onDelete: () => void;
}) {
  const droppable = useDroppable({ id: `item-${item.id}` });
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `item-${item.id}`,
  });
  const hasCoord = place.lat != null && place.lng != null;
  return (
    <li
      ref={(el) => {
        droppable.setNodeRef(el);
        onRegisterRef(el);
      }}
    >
      {/* SwipeRow: 좌로 swipe → 우측 trash 아이콘. Place 자체 삭제 (danger confirm).
          후보풀 개념이 없으므로 swipe = destructive delete.
          grip / 메뉴 트리거는 data-no-swipe 로 dnd-kit 드래그·메뉴 탭 제스처와 분리. */}
      <SwipeRow
        className="rounded-[var(--radius-md)]"
        overlap={12}
        actions={
          <button
            type="button"
            onClick={onDelete}
            aria-label={`${place.name} 삭제`}
            className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
              <path
                d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        }
      >
        <div
          ref={setNodeRef}
          // 행 본체 click → 통합 편집 dialog (장소 + DayItem). 우측 지도 아이콘·좌측 grip 은
          // stopPropagation 으로 본체 click 과 분리.
          // 드래그 listeners 는 좌측 grip 에만, touch-action: none 도 grip 에만 →
          // 모바일에서 행 위로 페이지 스크롤이 자연스럽게 동작.
          // hover 강조는 CSS 만으로 처리 (selectedPlaceId 변경 X, 자동 scroll 부작용 없음).
          role="button"
          tabIndex={0}
          onClick={onEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onEdit();
            }
          }}
          aria-label={`${place.name} 편집`}
          className={cn(
            // 우측 rounded 제거 — SwipeRow 마스크가 시각적 둥근 우측 처리. bite 로 뒷 빨간 패널 노출 방지.
            "group flex items-center gap-2 pl-1 pr-1 py-2 rounded-l-[var(--radius-md)] cursor-pointer",
            "bg-[var(--color-app)] border transition-[border-color,box-shadow]",
            selected || timeState === "now"
              ? "border-[var(--color-cyan)] shadow-[0_0_0_1px_var(--color-cyan)]"
              : "border-[var(--color-line)] hover:border-[var(--color-line-2)]",
            isDragging && "opacity-30",
            droppable.isOver &&
              "border-[var(--color-cyan)] shadow-[0_0_0_1px_var(--color-cyan)]",
            // Today 탭 시각 상태: past 는 흐림, now 는 cyan border (위에서 처리됨).
            timeState === "past" && "opacity-50",
          )}
        >
          {/* 좌측 grip 핸들 — 드래그 전용. click bubble 막아 본체 dialog 가 열리지 않게.
              data-no-swipe: SwipeRow 의 가로 swipe 와 dnd-kit 드래그 제스처 충돌 방지. */}
          <button
            {...attributes}
            {...listeners}
            type="button"
            data-no-swipe
            aria-label={`${place.name} 드래그로 이동`}
            onClick={(e) => e.stopPropagation()}
            className="tap-target shrink-0 w-6 h-9 flex items-center justify-center rounded-[var(--radius-xs)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-elevated)] cursor-grab active:cursor-grabbing transition"
            style={{ touchAction: "none" }}
          >
            <GripIcon className="w-3.5 h-3.5" />
          </button>
          <span
            className="font-mono font-bold text-[var(--text-body-s)] tabular-nums select-none w-5 text-center shrink-0 self-start mt-0.5"
            style={{ color: accent }}
          >
            {index + 1}
          </span>
          <span
            className="w-1 self-stretch rounded-full shrink-0 my-0.5"
            style={{ background: catColor(place.category as Category) }}
            aria-hidden
          />
          {/* 메타 3줄: 장소명 / 주소 / 시간. 주소·메모 없으면 해당 줄 omit. */}
          <div className="flex-1 min-w-0">
            <div
              className={cn(
                "text-[var(--text-body-s)] font-medium truncate leading-tight",
                timeState === "past" && "line-through",
              )}
            >
              {place.name}
            </div>
            {place.address && (
              <div className="text-[var(--text-micro)] text-[var(--color-text-3)] truncate mt-0.5 leading-tight">
                {place.address}
              </div>
            )}
            <div className="text-[var(--text-micro)] leading-tight mt-1 flex items-center gap-1.5 min-w-0">
              {/* 시간 칩 — 본체 click 과 동일하게 통합 편집 dialog 진입. 별도 stopPropagation 불필요.
                  data-no-swipe 만 두면 SwipeRow 의 가로 swipe 와 분리. */}
              <button
                type="button"
                data-no-swipe
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                aria-label={`${place.name} 편집`}
                className="pressable shrink-0 -my-0.5 px-1 py-0.5 -mx-1 rounded-[var(--radius-xs)] hover:bg-[var(--color-elevated)] transition-colors"
              >
                {item.startTime ? (
                  <span className="font-mono tabular-nums font-semibold text-[var(--color-text-2)]">
                    {item.startTime}
                    {item.durationMin != null && (
                      <span className="text-[var(--color-text-4)] ml-1 font-normal">
                        +{item.durationMin}m
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="font-mono tracking-wider text-[var(--color-text-4)]">
                    + 시간 추가
                  </span>
                )}
              </button>
              {item.memo && (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-3 h-3 text-[var(--color-amber)] shrink-0"
                  aria-label="메모 있음"
                >
                  <path
                    d="M8 6h12M8 12h12M8 18h8M4 6h.01M4 12h.01M4 18h.01"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </div>
          </div>

          {/* 우측 지도 아이콘 — 클릭 시 지도에서 해당 장소 포커스.
              좌표 없으면 비활성. data-no-swipe + stopPropagation 으로 swipe·본체 click 과 분리. */}
          {hasCoord && (
            <button
              type="button"
              data-no-swipe
              onClick={(e) => {
                e.stopPropagation();
                onFocusMap();
              }}
              aria-label={`${place.name} 지도에서 보기`}
              className="pressable tap-target shrink-0 w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-elevated)] transition"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-4 h-4"
                aria-hidden
              >
                <path
                  d="M12 21c-4 0-7-4-7-8a7 7 0 0 1 14 0c0 4-3 8-7 8Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <circle
                  cx="12"
                  cy="11"
                  r="2.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
            </button>
          )}
        </div>
      </SwipeRow>
    </li>
  );
}

function DragPreview({
  src,
  placeById,
  itemIndex,
}: {
  src: DragSource;
  placeById: Map<number, TripDetail["places"][number]>;
  itemIndex: Map<
    number,
    { dayId: number; orderIndex: number; placeId: number }
  >;
}) {
  const placeId = itemIndex.get(src.itemId)?.placeId;
  const place = placeId ? placeById.get(placeId) : null;
  if (!place) return null;
  return (
    <div
      className="rounded-[var(--radius-md)] bg-[var(--color-elevated)] border border-[var(--color-cyan)] px-3 py-2 text-[var(--text-body-s)] font-medium"
      style={{ boxShadow: "var(--shadow-float)" }}
    >
      {place.name}
    </div>
  );
}
