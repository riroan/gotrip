// Plan 뷰의 순수 함수 / 상수 / 타입.
// 컴포넌트와 분리해 단위 테스트 가능하게 두고, 메인 plan-view.tsx 가독성 회복.
import type { TripDetail } from "@/lib/hooks/use-trip-data";

export type Category = "food" | "sight" | "cafe" | "stay" | "etc" | null;

export const catColor = (c: Category): string => {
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

export const DAY_ACCENTS = [
  "var(--color-cyan)",
  "var(--color-violet)",
  "var(--color-amber)",
];

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
export function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// Today 탭 전용: item 의 시간 상태 (past / now / upcoming).
// startTime 없으면 upcoming 기본 (review issue 4 답변 A — minimal).
// 자정 넘는 일정은 end 를 23:59 로 cap (다음 Day 로 안 흘러가게).
export type ItemTimeState = "past" | "now" | "upcoming";

export function computeItemTimeState(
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
export type DragSource = { itemId: number; fromDayId: number };

export function parseDraggable(id: string | number): DragSource | null {
  const s = String(id);
  if (s.startsWith("item-")) {
    const itemId = Number(s.slice(5));
    return { itemId, fromDayId: 0 };
  }
  return null;
}

export type DropTarget =
  | { kind: "day"; dayId: number }
  | { kind: "itemBefore"; itemId: number; dayId: number };

// itemIndex (item.id → dayId/orderIndex/placeId) 가 필요해서 팩토리 함수.
// 팩토리는 메인 컴포넌트에서 useMemo 결과를 capture.
export function makeParseOver(
  itemIndex: Map<
    number,
    { dayId: number; orderIndex: number; placeId: number }
  >,
) {
  return function parseOver(id: string | number | undefined): DropTarget | null {
    if (id == null) return null;
    const s = String(id);
    if (s.startsWith("day-")) return { kind: "day", dayId: Number(s.slice(4)) };
    if (s.startsWith("item-")) {
      const itemId = Number(s.slice(5));
      const idx = itemIndex.get(itemId);
      if (idx) return { kind: "itemBefore", itemId, dayId: idx.dayId };
    }
    return null;
  };
}

export function findOriginalItem(trip: TripDetail, itemId: number) {
  for (const d of trip.days) {
    for (const it of d.items) if (it.id === itemId) return it;
  }
  return null;
}

export const DRAG_HINT_KEY = "gotrip-drag-hint-seen-v1";
export const COLLAPSE_KEY = (tripId: number) =>
  `gotrip-day-collapse-${tripId}`;
