"use client";

// Plan 뷰: 후보 풀 + Day 벤토 박스 + 드래그앤드롭.
// 낙관적 업데이트: 드래그 drop 시점에 TanStack Query 캐시에서 DayItem 재배치 →
// useLayoutMutation으로 서버 동기화. 실패 시 invalidate 로 서버 진실로 복구.
import { useMemo, useState } from "react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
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
import { tripKey, useLayoutMutation, type TripDetail } from "@/lib/hooks/use-trip-data";
import type { TripLayout, DayItemLayout } from "@/lib/schemas/layout";
import { cn } from "@/lib/utils";
import { PlaceDialog } from "./place-dialog";
import { DayItemDialog } from "./day-item-dialog";

type Props = {
  trip: TripDetail;
};

type Category = "food" | "sight" | "cafe" | "stay" | "etc" | null;
const catColor = (c: Category): string => {
  switch (c) {
    case "food": return "var(--color-cat-food)";
    case "sight": return "var(--color-cat-sight)";
    case "cafe": return "var(--color-cat-cafe)";
    case "stay": return "var(--color-cat-stay)";
    default: return "var(--color-fg-muted)";
  }
};

const DAY_ACCENTS = [
  "var(--color-accent-cyan)",
  "var(--color-accent-violet)",
  "var(--color-accent-amber)",
];

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// ---- 드래그 식별자 규칙 ----
// place-<id>       : 후보 풀의 Place (DayItem 아직 없음)
// item-<id>        : 기존 DayItem
// 드롭 가능 영역:
//   candidate-pool : 후보 풀
//   day-<dayId>    : 특정 Day 의 빈/트레일링 영역
//   item-<id>      : 기존 DayItem 위로 놓기 (그 자리에 삽입)

type DragSource =
  | { kind: "place"; placeId: number }
  | { kind: "item"; itemId: number; fromDayId: number };

function parseDraggable(id: string | number): DragSource | null {
  const s = String(id);
  if (s.startsWith("place-")) return { kind: "place", placeId: Number(s.slice(6)) };
  if (s.startsWith("item-")) {
    // fromDayId 는 useMemo 인덱스에서 조회해서 채워 넣음 (여기선 파싱만).
    const itemId = Number(s.slice(5));
    return { kind: "item", itemId, fromDayId: 0 };
  }
  return null;
}

type DropTarget =
  | { kind: "candidate" }
  | { kind: "day"; dayId: number }
  | { kind: "itemBefore"; itemId: number; dayId: number };

export function PlanView({ trip }: Props) {
  const qc = useQueryClient();
  const layoutMut = useLayoutMutation(trip.id);

  const [dragging, setDragging] = useState<DragSource | null>(null);
  const [dialogState, setDialogState] = useState<
    { open: false } | { open: true; mode: { kind: "create" } | { kind: "edit"; place: TripDetail["places"][number] } }
  >({ open: false });
  const [itemDialog, setItemDialog] = useState<
    | { open: false }
    | { open: true; itemId: number; placeId: number }
  >({ open: false });

  // 모바일 롱프레스 + 데스크탑 pointer. 두 센서 모두 activation delay 200ms.
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  // item id → (dayId, orderIndex, placeId) 인덱스
  const itemIndex = useMemo(() => {
    const map = new Map<number, { dayId: number; orderIndex: number; placeId: number }>();
    for (const d of trip.days) {
      for (let i = 0; i < d.items.length; i += 1) {
        const it = d.items[i];
        map.set(it.id, { dayId: d.id, orderIndex: i, placeId: it.placeId });
      }
    }
    return map;
  }, [trip.days]);

  // 사용자가 이미 Day에 배치한 Place 집합
  const placedPlaceIds = useMemo(() => {
    const s = new Set<number>();
    for (const d of trip.days) for (const it of d.items) s.add(it.placeId);
    return s;
  }, [trip.days]);

  const candidates = useMemo(
    () => trip.places.filter((p) => !placedPlaceIds.has(p.id)),
    [trip.places, placedPlaceIds],
  );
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

    // 현재 layout snapshot
    const next = structuredClone(trip) as TripDetail;

    // 모든 움직임을 "remove then insert" 로 단순화.
    // - src 를 기존 위치에서 제거
    // - tgt 에 맞춰 삽입

    // 1) src 제거
    if (src.kind === "item") {
      const day = next.days.find((d) => d.id === src.fromDayId);
      if (!day) return;
      day.items = day.items.filter((it) => it.id !== src.itemId);
      // order 재매기기
      day.items.forEach((it, i) => (it.order = i));
    }
    // place 는 후보 풀에서 제거할 필요 없음 (계산된 값)

    // 2) tgt 에 삽입 (candidate 로 이동하는 경우 DayItem 삭제가 됨 — 어디에도 안 넣음)
    if (tgt.kind === "candidate") {
      if (src.kind === "place") {
        // no-op: 아직 배치 안 된 Place 를 후보 풀에 다시 놓는 건 아무 의미 없음
        return;
      }
      // item → candidate: 서버 layout 에서 이 item 은 빠지므로 삭제됨
    } else {
      const day = next.days.find((d) => d.id === tgt.dayId);
      if (!day) return;

      let insertAt = day.items.length;
      if (tgt.kind === "itemBefore") {
        insertAt = day.items.findIndex((it) => it.id === tgt.itemId);
        if (insertAt < 0) insertAt = day.items.length;
      }

      if (src.kind === "place") {
        // 새 DayItem (id 미정, 서버가 부여) — 임시 negative id 로 표시
        day.items.splice(insertAt, 0, {
          id: -Math.floor(Math.random() * 1_000_000_000),
          placeId: src.placeId,
          order: 0,
          startTime: null,
          durationMin: null,
          memo: null,
        });
      } else {
        // 기존 item 이동 — 원본 필드 유지
        const original = findOriginalItem(trip, src.itemId);
        if (!original) return;
        day.items.splice(insertAt, 0, { ...original });
      }
      // order 재매기기
      day.items.forEach((it, i) => (it.order = i));
    }

    // 3) 낙관적 캐시 업데이트
    qc.setQueryData(tripKey(trip.id), next);

    // 4) 서버 전송할 layout payload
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

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <section className="mb-6">
          <header className="flex items-baseline justify-between mb-2 px-1">
            <h2 className="text-[11px] tracking-wider uppercase text-[color:var(--color-fg-muted)] font-bold">
              후보지 · {candidates.length}
            </h2>
            <button
              onClick={() => setDialogState({ open: true, mode: { kind: "create" } })}
              className="text-xs text-[color:var(--color-accent-cyan)] font-semibold"
            >
              + 추가
            </button>
          </header>
          <CandidatePool
            candidates={candidates}
            onEditPlace={(place) => setDialogState({ open: true, mode: { kind: "edit", place } })}
          />
        </section>

        <div className="space-y-3">
          {trip.days.map((d, idx) => {
            const accent = DAY_ACCENTS[idx % DAY_ACCENTS.length];
            return (
              <DayBox
                key={d.id}
                day={d}
                dayNumber={idx + 1}
                accent={accent}
                placeById={placeById}
                onEditPlace={(place) => setDialogState({ open: true, mode: { kind: "edit", place } })}
                onEditItem={(itemId, placeId) => setItemDialog({ open: true, itemId, placeId })}
              />
            );
          })}
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
          {dragging && (
            <DragPreview src={dragging} placeById={placeById} itemIndex={itemIndex} />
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
            ? (trip.days.flatMap((d) => d.items).find((it) => it.id === itemDialog.itemId) ?? null)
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

// ---- 서브 컴포넌트 ----

function CandidatePool({
  candidates,
  onEditPlace,
}: {
  candidates: TripDetail["places"];
  onEditPlace: (p: TripDetail["places"][number]) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: "candidate-pool" });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-[var(--radius-bento)] border bg-[color:var(--color-surface)]/50 p-3 transition min-h-[80px]",
        isOver ? "border-[color:var(--color-accent-cyan)]" : "border-[color:var(--color-border)]",
      )}
    >
      {candidates.length === 0 ? (
        <p className="text-xs text-[color:var(--color-fg-subtle)] text-center py-4">
          후보지가 비어있음. 위 "+ 추가" 로 새 장소를 넣어.
        </p>
      ) : (
        <div className="flex gap-2 flex-wrap">
          {candidates.map((p) => (
            <CandidateChip key={p.id} place={p} onEdit={() => onEditPlace(p)} />
          ))}
        </div>
      )}
    </div>
  );
}

function CandidateChip({
  place,
  onEdit,
}: {
  place: TripDetail["places"][number];
  onEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `place-${place.id}`,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      className={cn(
        "group relative rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] pl-3 pr-2 py-2 flex items-center gap-2 touch-none",
        isDragging && "opacity-40",
      )}
      style={{ touchAction: "none" }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: catColor(place.category as Category) }}
        aria-hidden
      />
      <button
        {...listeners}
        className="text-sm font-medium cursor-grab active:cursor-grabbing select-none"
        aria-label={`${place.name} 드래그`}
      >
        {place.name}
      </button>
      <button
        onClick={onEdit}
        className="ml-1 text-[color:var(--color-fg-muted)] opacity-0 group-hover:opacity-100 transition text-xs"
        aria-label={`${place.name} 편집`}
      >
        ⋯
      </button>
    </div>
  );
}

function DayBox({
  day,
  dayNumber,
  accent,
  placeById,
  onEditPlace,
  onEditItem,
}: {
  day: TripDetail["days"][number];
  dayNumber: number;
  accent: string;
  placeById: Map<number, TripDetail["places"][number]>;
  onEditPlace: (p: TripDetail["places"][number]) => void;
  onEditItem: (itemId: number, placeId: number) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `day-${day.id}` });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "rounded-[var(--radius-bento)] border p-3 transition",
        isOver ? "border-[color:var(--color-accent-cyan)] bg-[color:var(--color-accent-cyan)]/[0.05]" : "border-[color:var(--color-border)] bg-[color:var(--color-surface)]/40",
      )}
      style={{ ["--day-accent" as string]: accent }}
    >
      <header className="flex items-baseline justify-between px-1 pb-2">
        <h2 className="font-bold">
          <span className="font-mono mr-2" style={{ color: accent }}>
            DAY {String(dayNumber).padStart(2, "0")}
          </span>
          <span className="text-sm font-medium text-[color:var(--color-fg-muted)]">
            {dayMarker(day.date)}
          </span>
        </h2>
        <span className="text-[11px] font-mono text-[color:var(--color-fg-muted)]">
          {day.items.length} STOPS
        </span>
      </header>
      {day.items.length === 0 ? (
        <div className="text-xs text-[color:var(--color-fg-subtle)] text-center py-5">
          여기로 후보지를 드래그해.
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
                onEditPlace={() => onEditPlace(place)}
                onEditTiming={() => onEditItem(it.id, place.id)}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DayItemRow({
  item,
  index,
  accent,
  place,
  onEditPlace,
  onEditTiming,
}: {
  item: TripDetail["days"][number]["items"][number];
  index: number;
  accent: string;
  place: TripDetail["places"][number];
  onEditPlace: () => void;
  onEditTiming: () => void;
}) {
  const droppable = useDroppable({ id: `item-${item.id}` });
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `item-${item.id}`,
  });
  return (
    <li ref={droppable.setNodeRef}>
      <div
        ref={setNodeRef}
        {...attributes}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-lg bg-[color:var(--color-bg)] border border-[color:var(--color-border)] group relative",
          isDragging && "opacity-40",
          droppable.isOver && "ring-1 ring-[color:var(--color-accent-cyan)] ring-offset-0",
        )}
      >
        <span
          className="font-mono font-bold text-base select-none"
          style={{ color: accent }}
        >
          {index + 1}
        </span>
        <span
          className="w-1 h-1 rounded-full shrink-0"
          style={{ background: catColor(place.category as Category) }}
          aria-hidden
        />
        {/* drag 핸들 = 이름 영역. 롱프레스 200ms 로 drag 활성. 짧은 탭은 편집. */}
        <button
          {...listeners}
          onClick={(e) => {
            // dnd-kit 은 롱프레스 완료 시 isDragging 세움. 그렇지 않은 클릭은 여기로.
            if (!isDragging) onEditTiming();
            e.preventDefault();
          }}
          className="flex-1 text-left cursor-pointer active:cursor-grabbing select-none min-w-0 touch-none"
          style={{ touchAction: "none" }}
          aria-label={`${place.name} — 시간·메모 편집 (롱프레스로 드래그)`}
        >
          <div className="text-sm font-medium truncate">{place.name}</div>
          <div className="text-[11px] text-[color:var(--color-fg-muted)] truncate">
            {place.address || "주소 없음"}
          </div>
        </button>
        {item.startTime ? (
          <button
            onClick={onEditTiming}
            className="font-mono text-xs text-[color:var(--color-fg-muted)] hover:text-white shrink-0"
          >
            {item.startTime}
          </button>
        ) : (
          <button
            onClick={onEditTiming}
            className="font-mono text-[10px] text-[color:var(--color-fg-subtle)] hover:text-[color:var(--color-accent-cyan)] opacity-60 group-hover:opacity-100 transition shrink-0"
          >
            시간+
          </button>
        )}
        <button
          onClick={onEditPlace}
          className="text-xs text-[color:var(--color-fg-muted)] opacity-0 group-hover:opacity-100 transition shrink-0 ml-1"
          aria-label={`${place.name} 장소 편집`}
          title="장소 자체 편집"
        >
          ⋯
        </button>
      </div>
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
  itemIndex: Map<number, { dayId: number; orderIndex: number; placeId: number }>;
}) {
  const placeId =
    src.kind === "place" ? src.placeId : itemIndex.get(src.itemId)?.placeId;
  const place = placeId ? placeById.get(placeId) : null;
  if (!place) return null;
  return (
    <div className="rounded-lg bg-[color:var(--color-surface-raised)] border border-[color:var(--color-accent-cyan)] px-3 py-2 text-sm font-medium shadow-xl">
      {place.name}
    </div>
  );
}
