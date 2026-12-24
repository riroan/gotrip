// Plan 뷰의 순수 함수 / 상수 / 타입.
// 컴포넌트와 분리해 단위 테스트 가능하게 두고, 메인 plan-view.tsx 가독성 회복.
import { wallClockNow } from "@/lib/booking-time";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { isOutdoor, isSunny, isWet, type DayWeather } from "@/lib/weather";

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

// Day 박스 헤더용 한 줄 마커. lib/trip-helpers.ts 의 공용 포맷터로 통합.
export { formatDayMarker as dayMarker } from "@/lib/trip-helpers";

// Today 탭 전용: item 의 시간 상태 (past / now / upcoming).
// startTime 없으면 upcoming 기본 (review issue 4 답변 A — minimal).
// 자정 넘는 일정은 end 를 23:59 로 cap (다음 Day 로 안 흘러가게).
export type ItemTimeState = "past" | "now" | "upcoming";

/**
 * 머무는 시간 — 안 적은 곳은 2시간(다음 시각 있는 일정이 더 이르면 그때까지).
 * 기본 1시간이면 11:00 공원이 12:00 에 '지남'이 돼 Today 의 '지금' 카드(길찾기)가 사라졌음.
 */
export function stayMinutes(items: Array<{ startTime: string | null; durationMin: number | null }>, i: number): number | null {
  const it = items[i];
  if (!it?.startTime || it.durationMin != null) return it?.durationMin ?? null;
  const min = (t: string) => { const [h, m] = t.split(":"); return (Number(h) || 0) * 60 + (Number(m) || 0); };
  const next = items.slice(i + 1).find((x) => x.startTime)?.startTime;
  const gap = next ? min(next) - min(it.startTime) : 0;
  return gap > 0 ? Math.min(120, gap) : 120;
}

export function computeItemTimeState(
  startTime: string | null,
  durationMin: number | null,
  dayDateISO: string,
  now: Date,
  /** 여행지 시간대 — 주면 '지금'을 그 시간대의 벽시계로 비교 (기기 시간대가 여행지와 달라도 맞게) */
  timeZone?: string,
): ItemTimeState {
  if (!startTime) return "upcoming";
  if (timeZone) {
    // 여행지 벽시계끼리 문자열로 비교 ("YYYY-MM-DDTHH:mm") — Date 를 만들지 않아 기기 시간대·서머타임 영향 없음
    const wall = wallClockNow(timeZone, now);
    const m = /^(\d{1,2}):(\d{2})$/.exec(startTime);
    if (wall && m) {
      const ymd0 = dayDateISO.slice(0, 10);
      const startMin = Number(m[1]) * 60 + Number(m[2]);
      // 자정을 넘기면 그날 23:59 까지 (아래 기기 시간대 계산과 같은 규칙)
      const endMin = Math.min(24 * 60 - 1, startMin + (durationMin ?? 60));
      const key = (min: number) => `${ymd0}T${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
      if (wall >= key(endMin)) return "past";
      if (wall >= key(startMin)) return "now";
      return "upcoming";
    }
  }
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

// dnd-kit DragOverlay 의 drop 애니메이션. inline object 였던 것을 상수로 빼서
// 매 render 마다 새 객체 참조가 만들어지는 것을 방지.
export const DROP_ANIMATION = {
  duration: 180,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

// 비 예보 + 야외 일정인 날 → 통째로 바꿀 맑은 날 (from 이후, 야외 일정 없는 첫 날).
// 다녀온 곳이 있는 날은 옮기면 기록이 엉뚱한 날로 가서 양쪽 다 제외.
export function sunnySwapTargets(
  days: { id: number; date: string; items: { placeId: number; visitedAt: string | null }[] }[],
  weather: Record<string, DayWeather>,
  placeById: Map<number, { name: string; alias?: string | null }>,
  from: number,
  /** 바꾸면 안 되는 날 — 비행기·이동·예약이 있는 날, 당일치기·쉬는 날 */
  skip: (i: number) => boolean = () => false,
  /** 그 장소를 그날 가도 되는지 (다른 도시로 옮긴 날 X) */
  fits: (placeId: number, iso: string) => boolean = () => true,
): Map<number, { id: number; n: number }> {
  const allFit = (a: (typeof days)[number], b: (typeof days)[number]) => a.items.every((it) => fits(it.placeId, b.date.slice(0, 10)));
  const outdoor = (d: (typeof days)[number]) =>
    d.items.some((it) => {
      const p = placeById.get(it.placeId);
      return p && !it.visitedAt && isOutdoor(p);
    });
  const visited = (d: (typeof days)[number]) => d.items.some((it) => it.visitedAt);
  const m = new Map<number, { id: number; n: number }>();
  days.forEach((d, i) => {
    if (i < from || skip(i) || visited(d) || !isWet(weather[d.date.slice(0, 10)]) || !outdoor(d)) return;
    const j = days.findIndex(
      (o, k) => k >= from && k !== i && !skip(k) && !visited(o) && isSunny(weather[o.date.slice(0, 10)]) && !outdoor(o) && allFit(d, o) && allFit(o, d),
    );
    if (j >= 0) m.set(d.id, { id: days[j].id, n: j + 1 });
  });
  return m;
}
