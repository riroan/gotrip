"use client";

// Plan 뷰: 후보 풀 + Day 벤토 박스 + 드래그앤드롭 + UX 폴리싱
// - 드래그 힌트 배너 (최초 1회, localStorage 해제)
// - Day 접기/펼치기 (localStorage 기억)
// - 오늘 Day 하이라이트 (Trip.timezone 기준)
// - 후보 6+ 시 카테고리 필터
// - DayItemRow 메모/소요시간 인디케이터
// - Plan↔Map 양방향 선택 동기화
// - dnd-kit KeyboardSensor (접근성)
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
import {
  Menu,
  MenuTrigger,
  MenuContent,
  MenuItem,
  SwipeRow,
  useConfirm,
} from "@/components/ui";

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

const CATEGORY_LABELS: Record<Exclude<Category, null>, string> = {
  food: "식당",
  sight: "관광",
  cafe: "카페",
  stay: "숙소",
  etc: "기타",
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

// ---- 드래그 식별자 규칙 ----
type DragSource =
  | { kind: "place"; placeId: number }
  | { kind: "item"; itemId: number; fromDayId: number };

function parseDraggable(id: string | number): DragSource | null {
  const s = String(id);
  if (s.startsWith("place-"))
    return { kind: "place", placeId: Number(s.slice(6)) };
  if (s.startsWith("item-")) {
    const itemId = Number(s.slice(5));
    return { kind: "item", itemId, fromDayId: 0 };
  }
  return null;
}

type DropTarget =
  | { kind: "candidate" }
  | { kind: "day"; dayId: number }
  | { kind: "itemBefore"; itemId: number; dayId: number };

type Props = {
  trip: TripDetail;
  todayIdx: number;
  // 외부(Map → Plan 전환 등)에서 set 된 강조 대상 placeId. hover 로는 이제 변경되지 않음.
  selectedPlaceId: number | null;
  onFocusMap: (placeId: number) => void;
};

const DRAG_HINT_KEY = "gotrip-drag-hint-seen-v1";
const COLLAPSE_KEY = (tripId: number) => `gotrip-day-collapse-${tripId}`;

export function PlanView({
  trip,
  todayIdx,
  selectedPlaceId,
  onFocusMap,
}: Props) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);
  const deletePlaceMut = useDeletePlace(trip.id);
  const confirm = useConfirm();

  const [dragging, setDragging] = useState<DragSource | null>(null);
  const [dialogState, setDialogState] = useState<
    | { open: false }
    | {
        open: true;
        mode:
          | { kind: "create" }
          | { kind: "edit"; place: TripDetail["places"][number] };
      }
  >({ open: false });
  const [itemDialog, setItemDialog] = useState<
    | { open: false }
    | { open: true; itemId: number; placeId: number }
  >({ open: false });

  // 카테고리 필터 (후보지 풀)
  const [catFilter, setCatFilter] = useState<"all" | Exclude<Category, null>>(
    "all",
  );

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

  const placedPlaceIds = useMemo(() => {
    const s = new Set<number>();
    for (const d of trip.days) for (const it of d.items) s.add(it.placeId);
    return s;
  }, [trip.days]);

  const allCandidates = useMemo(
    () => trip.places.filter((p) => !placedPlaceIds.has(p.id)),
    [trip.places, placedPlaceIds],
  );
  const candidates = useMemo(() => {
    if (catFilter === "all") return allCandidates;
    return allCandidates.filter((p) => (p.category ?? "etc") === catFilter);
  }, [allCandidates, catFilter]);

  const placeById = useMemo(() => {
    const m = new Map<number, TripDetail["places"][number]>();
    for (const p of trip.places) m.set(p.id, p);
    return m;
  }, [trip.places]);

  function onDragStart(e: DragStartEvent) {
    const src = parseDraggable(e.active.id);
    if (src?.kind === "item") {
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
    if (s === "candidate-pool") return { kind: "candidate" };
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
    if (!src || !tgt) return;

    // parseDraggable 은 fromDayId 를 0 으로 초기화만 함. onDragStart 에서 꽂은 값은
    // dragging state 에 저장되지만 onDragEnd 의 src 는 새로 파싱되어 0 이 되어있음.
    // → 여기서 itemIndex 로 다시 룩업해야 출발 Day 를 제대로 찾음.
    if (src.kind === "item") {
      const idx = itemIndex.get(src.itemId);
      if (!idx) return;
      src.fromDayId = idx.dayId;
    }

    const next = structuredClone(trip) as TripDetail;

    if (src.kind === "item") {
      const day = next.days.find((d) => d.id === src.fromDayId);
      if (!day) return;
      day.items = day.items.filter((it) => it.id !== src.itemId);
      day.items.forEach((it, i) => (it.order = i));
    }

    if (tgt.kind === "candidate") {
      if (src.kind === "place") return;
      // item → candidate: 제거만, 삽입 없음 → 서버 reconcile 시 DayItem 삭제됨
    } else {
      const day = next.days.find((d) => d.id === tgt.dayId);
      if (!day) return;
      let insertAt = day.items.length;
      if (tgt.kind === "itemBefore") {
        const idx = day.items.findIndex((it) => it.id === tgt.itemId);
        insertAt = idx < 0 ? day.items.length : idx;
        // closestCorners 가 마지막 item 아래 영역에서도 그 마지막 item 을 over 로 잡아
        // 항상 "그 item 위" 에 삽입되던 문제 보정. active 의 중심 Y 가 over 중심보다
        // 아래면 +1 하여 "그 item 다음" 위치(맨 끝 포함)로 삽입.
        if (idx >= 0) {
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
      if (src.kind === "place") {
        day.items.splice(insertAt, 0, {
          id: -Math.floor(Math.random() * 1_000_000_000),
          placeId: src.placeId,
          order: 0,
          startTime: null,
          durationMin: null,
          memo: null,
        });
      } else {
        const original = findOriginalItem(trip, src.itemId);
        if (!original) return;
        day.items.splice(insertAt, 0, { ...original });
      }
      day.items.forEach((it, i) => (it.order = i));
    }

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

  const showCatFilter = allCandidates.length >= 6;

  // ---- swipe-to-delete 핸들러 ----
  // Day item swipe → 빼기 (Place 는 후보풀 복귀, 비파괴 — drag-to-pool 과 동일 의미라 confirm 없음)
  function deleteDayItem(itemId: number) {
    const next = structuredClone(trip) as TripDetail;
    let removed = false;
    for (const d of next.days) {
      const idx = d.items.findIndex((it) => it.id === itemId);
      if (idx < 0) continue;
      d.items.splice(idx, 1);
      d.items.forEach((it, i) => (it.order = i));
      removed = true;
      break;
    }
    if (!removed) return;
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

  // 후보지 chip swipe → Place 자체 삭제 (파괴적, confirm 필수)
  async function deletePlace(placeId: number, placeName: string) {
    const ok = await confirm({
      title: "이 장소를 삭제할까?",
      description: `"${placeName}" — 후보지·Day 배치 모두 사라져. 되돌릴 수 없음.`,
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
                  후보지를 Day 로, Day 내에서 순서 바꾸기, Day 간 이동 모두 가능.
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

        {/* 후보지 */}
        <section className="mb-8">
          <header className="flex items-baseline justify-between mb-3 px-1">
            <h2 className="text-[var(--text-micro)] tracking-wider uppercase text-[var(--color-text-3)] font-bold">
              후보지{" "}
              <span className="text-[var(--color-text-4)] font-mono ml-1">
                {allCandidates.length}
              </span>
            </h2>
            <button
              type="button"
              onClick={() =>
                setDialogState({ open: true, mode: { kind: "create" } })
              }
              className="pressable tap-target text-[var(--text-caption)] text-[var(--color-cyan)] font-semibold px-2 py-1 -mr-2 rounded-[var(--radius-sm)] hover:bg-[var(--color-elevated)]"
            >
              + 추가
            </button>
          </header>

          {showCatFilter && (
            <CategoryFilter value={catFilter} onChange={setCatFilter} />
          )}

          <CandidatePool
            candidates={candidates}
            selectedPlaceId={selectedPlaceId}
            onEditPlace={(place) =>
              setDialogState({ open: true, mode: { kind: "edit", place } })
            }
            onDeletePlace={deletePlace}
          />
        </section>

        {/* Day 박스들 */}
        <div className="space-y-3">
          {trip.days.map((d, idx) => {
            const accent = DAY_ACCENTS[idx % DAY_ACCENTS.length];
            return (
              <DayBox
                key={d.id}
                day={d}
                dayNumber={idx + 1}
                accent={accent}
                isToday={idx === todayIdx}
                isCollapsed={!!collapsed[d.id]}
                onToggleCollapse={() => toggleCollapse(d.id)}
                placeById={placeById}
                selectedPlaceId={selectedPlaceId}
                rowRefs={rowRefs}
                onFocusMap={onFocusMap}
                onEditPlace={(place) =>
                  setDialogState({ open: true, mode: { kind: "edit", place } })
                }
                onEditItem={(itemId, placeId) =>
                  setItemDialog({ open: true, itemId, placeId })
                }
                onDeleteItem={deleteDayItem}
              />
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
        open={dialogState.open}
        onOpenChange={(v) => setDialogState(v ? dialogState : { open: false })}
        mode={dialogState.open ? dialogState.mode : { kind: "create" }}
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

// ---- 카테고리 필터 ----

function CategoryFilter({
  value,
  onChange,
}: {
  value: "all" | Exclude<Category, null>;
  onChange: (v: "all" | Exclude<Category, null>) => void;
}) {
  const opts: Array<{
    key: "all" | Exclude<Category, null>;
    label: string;
    color?: string;
  }> = [
    { key: "all", label: "전체" },
    { key: "food", label: "식당", color: catColor("food") },
    { key: "sight", label: "관광", color: catColor("sight") },
    { key: "cafe", label: "카페", color: catColor("cafe") },
    { key: "stay", label: "숙소", color: catColor("stay") },
    { key: "etc", label: "기타", color: catColor("etc") },
  ];
  return (
    <div className="flex gap-1.5 overflow-x-auto mb-3 pb-1 -mx-1 px-1 scrollbar-hidden">
      {opts.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            className={cn(
              // 28px 시각 사이즈 유지 + 모바일 hit area 44px (tap-target).
              "pressable tap-target shrink-0 inline-flex items-center gap-1.5 px-3 h-7 rounded-[var(--radius-pill)] text-[var(--text-caption)] font-semibold border transition-colors",
              active
                ? "border-[var(--color-text-2)] bg-[var(--color-elevated)] text-[var(--color-text)]"
                : "border-[var(--color-line)] text-[var(--color-text-3)] hover:border-[var(--color-line-2)]",
            )}
          >
            {o.color && (
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: o.color }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---- 후보 풀 ----

function CandidatePool({
  candidates,
  selectedPlaceId,
  onEditPlace,
  onDeletePlace,
}: {
  candidates: TripDetail["places"];
  selectedPlaceId: number | null;
  onEditPlace: (p: TripDetail["places"][number]) => void;
  onDeletePlace: (id: number, name: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: "candidate-pool" });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "liftable rounded-[var(--radius-xl)] border p-3 min-h-[88px]",
        isOver
          ? "border-[var(--color-cyan)] bg-[color-mix(in_oklab,var(--color-cyan)_8%,var(--color-surface))]"
          : "border-[var(--color-line)] bg-[var(--color-surface)]",
      )}
    >
      {candidates.length === 0 ? (
        <p className="text-[var(--text-caption)] text-[var(--color-text-4)] text-center py-5">
          필터 결과 없음 · 상단 <b className="text-[var(--color-text-3)]">+ 추가</b> 로 새 장소
        </p>
      ) : (
        <div className="flex gap-2 flex-wrap">
          {candidates.map((p) => (
            <CandidateChip
              key={p.id}
              place={p}
              selected={selectedPlaceId === p.id}
              onEdit={() => onEditPlace(p)}
              onDelete={() => onDeletePlace(p.id, p.name)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CandidateChip({
  place,
  selected,
  onEdit,
  onDelete,
}: {
  place: TripDetail["places"][number];
  selected: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `place-${place.id}`,
  });
  return (
    // chip 본체는 click → 편집 dialog. drag listener 는 좌측 grip 핸들에만 부착.
    // 이전엔 chip 전체가 touch-action:none 이라 모바일에서 chip 위 페이지 스크롤이 막힘.
    // SwipeRow 로 감싸 → 좌로 swipe 시 우측 "삭제" 버튼. grip 은 data-no-swipe 로 분리.
    <SwipeRow
      className="rounded-[var(--radius-pill)] inline-block"
      actionWidth={56}
      overlap={18}
      actions={
        <button
          type="button"
          onClick={onDelete}
          aria-label={`${place.name} 삭제`}
          className="pressable w-full h-full flex items-center justify-center bg-[var(--color-danger)] text-[var(--color-app)] cursor-pointer"
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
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
          // 우측 rounded 제거 — SwipeRow pill 마스크가 시각적 둥근 우측 처리.
          "group relative inline-flex items-center gap-1 pl-1 pr-2 h-9 rounded-l-[var(--radius-pill)] border transition-[border-color,background-color] cursor-pointer",
          selected
            ? "bg-[var(--color-elevated)] border-[var(--color-cyan)]"
            : "bg-[var(--color-elevated)] border-[var(--color-line)] hover:border-[var(--color-line-2)]",
          isDragging && "opacity-30",
        )}
      >
        {/* 좌측 grip 핸들 — 드래그 전용. click bubble 막아 본체 편집 dialog 가 열리지 않게.
            data-no-swipe: SwipeRow 의 swipe 와 dnd-kit 드래그 제스처 충돌 방지. */}
        <button
          {...attributes}
          {...listeners}
          type="button"
          data-no-swipe
          aria-label={`${place.name} 드래그`}
          onClick={(e) => e.stopPropagation()}
          className="tap-target shrink-0 w-5 h-7 flex items-center justify-center rounded-[var(--radius-xs)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-overlay)] cursor-grab active:cursor-grabbing transition"
          style={{ touchAction: "none" }}
        >
          <GripIcon className="w-3.5 h-3.5" />
        </button>
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ background: catColor(place.category as Category) }}
          aria-hidden
        />
        <span className="text-[var(--text-body-s)] font-medium select-none px-1">
          {place.name}
        </span>
      </div>
    </SwipeRow>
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
  onEditPlace,
  onEditItem,
  onDeleteItem,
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
  onEditPlace: (p: TripDetail["places"][number]) => void;
  onEditItem: (itemId: number, placeId: number) => void;
  onDeleteItem: (itemId: number) => void;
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
          {day.items.length === 0 ? (
            <div className="text-[var(--text-caption)] text-[var(--color-text-4)] text-center py-6 border border-dashed border-[var(--color-line)] rounded-[var(--radius-md)]">
              여기로 후보지를 드래그
            </div>
          ) : (
            <ul className="space-y-1.5">
              {day.items.map((it, i) => {
                const place = placeById.get(it.placeId);
                if (!place) return null;
                return (
                  <DayItemRow
                    key={it.id}
                    item={it}
                    index={i}
                    accent={accent}
                    place={place}
                    selected={selectedPlaceId === place.id}
                    onRegisterRef={(el) => {
                      if (el) rowRefs.current.set(place.id, el);
                      else rowRefs.current.delete(place.id);
                    }}
                    onEditPlace={() => onEditPlace(place)}
                    onEditTiming={() => onEditItem(it.id, place.id)}
                    onFocusMap={() => onFocusMap(place.id)}
                    onDelete={() => onDeleteItem(it.id)}
                  />
                );
              })}
            </ul>
          )}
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
  onRegisterRef,
  onEditPlace,
  onEditTiming,
  onFocusMap,
  onDelete,
}: {
  item: TripDetail["days"][number]["items"][number];
  index: number;
  accent: string;
  place: TripDetail["places"][number];
  selected: boolean;
  onRegisterRef: (el: HTMLLIElement | null) => void;
  onEditPlace: () => void;
  onEditTiming: () => void;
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
      {/* SwipeRow: 좌로 swipe → 우측 trash 아이콘. Place 자체 삭제가 아니라
          이 Day 에서 빼기 (drag-to-pool 과 동일 의미). grip / 메뉴 트리거는
          data-no-swipe 로 dnd-kit 드래그·메뉴 탭 제스처와 분리. */}
      <SwipeRow
        className="rounded-[var(--radius-md)]"
        overlap={12}
        actions={
          <button
            type="button"
            onClick={onDelete}
            aria-label={`${place.name} Day 에서 빼기`}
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
          // 행 본체 click → timing 편집 dialog. 좌측 grip 핸들/우측 메뉴/내부 액션 button
          // 들은 stopPropagation 으로 본체 click 과 분리.
          // 드래그 listeners 는 좌측 grip 에만, touch-action: none 도 grip 에만 →
          // 모바일에서 행 위로 페이지 스크롤이 자연스럽게 동작.
          // hover 강조는 CSS 만으로 처리 (selectedPlaceId 변경 X, 자동 scroll 부작용 없음).
          role="button"
          tabIndex={0}
          onClick={onEditTiming}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onEditTiming();
            }
          }}
          aria-label={`${place.name} 시간·메모 편집`}
          className={cn(
            // 우측 rounded 제거 — SwipeRow 마스크가 시각적 둥근 우측 처리. bite 로 뒷 빨간 패널 노출 방지.
            "group flex items-center gap-2 pl-1 pr-1 py-2 rounded-l-[var(--radius-md)] cursor-pointer",
            "bg-[var(--color-app)] border transition-[border-color,box-shadow]",
            selected
              ? "border-[var(--color-cyan)] shadow-[0_0_0_1px_var(--color-cyan)]"
              : "border-[var(--color-line)] hover:border-[var(--color-line-2)]",
            isDragging && "opacity-30",
            droppable.isOver &&
              "border-[var(--color-cyan)] shadow-[0_0_0_1px_var(--color-cyan)]",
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
            <div className="text-[var(--text-body-s)] font-medium truncate leading-tight">
              {place.name}
            </div>
            {place.address && (
              <div className="text-[var(--text-micro)] text-[var(--color-text-3)] truncate mt-0.5 leading-tight">
                {place.address}
              </div>
            )}
            <div className="text-[var(--text-micro)] leading-tight mt-1 flex items-center gap-1.5 min-w-0">
              {item.startTime ? (
                <span className="shrink-0 font-mono tabular-nums font-semibold text-[var(--color-text-2)]">
                  {item.startTime}
                  {item.durationMin != null && (
                    <span className="text-[var(--color-text-4)] ml-1 font-normal">
                      +{item.durationMin}m
                    </span>
                  )}
                </span>
              ) : (
                <span className="shrink-0 font-mono tracking-wider text-[var(--color-text-4)]">
                  + 시간 추가
                </span>
              )}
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

          {/* map·edit 은 ⋮ 메뉴로 통합. wrapper 에서 click bubble 막음.
              data-no-swipe: 메뉴 트리거 탭이 swipe 시작으로 오인되지 않도록. */}
          <div
            data-no-swipe
            className="flex items-center shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <Menu>
              <MenuTrigger asChild>
                <button
                  type="button"
                  className="pressable tap-target w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-4)] hover:text-[var(--color-text-2)] hover:bg-[var(--color-elevated)] transition"
                  aria-label={`${place.name} 동작 더 보기`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="w-4 h-4"
                    aria-hidden
                  >
                    <circle cx="5" cy="12" r="1.5" />
                    <circle cx="12" cy="12" r="1.5" />
                    <circle cx="19" cy="12" r="1.5" />
                  </svg>
                </button>
              </MenuTrigger>
              <MenuContent>
                {hasCoord && (
                  <MenuItem onSelect={onFocusMap}>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      className="w-4 h-4 shrink-0"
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
                    지도에서 보기
                  </MenuItem>
                )}
                <MenuItem onSelect={onEditPlace}>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="w-4 h-4 shrink-0"
                    aria-hidden
                  >
                    <path
                      d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  장소 편집
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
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
  const placeId =
    src.kind === "place" ? src.placeId : itemIndex.get(src.itemId)?.placeId;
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
