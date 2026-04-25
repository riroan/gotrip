// Cross-list drag — TripDetail 단에서 모든 bounds + drag 상태 관리.
// 각 row / day box 가 onLayout + measureInWindow 로 절대 Y 등록.
// drop 시 fingerY + 캐시된 bounds 로 target dayId/idx 계산.

export type ItemBound = {
  dayId: number;
  idx: number;
  top: number; // window Y
  bottom: number;
};

// Day box 의 items 영역 + box 전체.
export type DayBound = {
  boxTop: number;
  boxBottom: number;
};

export type DragInfo = {
  itemId: number;
  fromDayId: number;
  fromIdx: number;
  placeName: string;
  category: string | null;
};

export type DropTarget = { dayId: number; idx: number };

// finger Y 와 캐시된 bounds 로 drop target 계산.
// 1. 어느 Day box 위인지 (boxTop ≤ Y ≤ boxBottom)
// 2. 그 Day 안의 items 중 finger 가 어느 슬롯에 들어갈지 (item 중심 Y 비교)
//    - finger 가 첫 item 위 이상 → idx 0
//    - 두 item 사이 → 그 사이 idx
//    - 마지막 item 아래 → items.length (끝)
export function computeDropTarget(
  fingerY: number,
  itemBounds: Map<number, ItemBound>,
  dayBounds: Map<number, DayBound>,
): DropTarget | null {
  let inDayId: number | null = null;
  for (const [dayId, b] of dayBounds) {
    if (fingerY >= b.boxTop && fingerY <= b.boxBottom) {
      inDayId = dayId;
      break;
    }
  }
  if (inDayId == null) return null;

  const items: ItemBound[] = [];
  for (const b of itemBounds.values()) {
    if (b.dayId === inDayId) items.push(b);
  }
  items.sort((a, b) => a.idx - b.idx);

  if (items.length === 0) return { dayId: inDayId, idx: 0 };

  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    const mid = (it.top + it.bottom) / 2;
    if (fingerY < mid) return { dayId: inDayId, idx: i };
  }
  return { dayId: inDayId, idx: items.length };
}
