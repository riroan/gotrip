// 트립 상세의 cross-list drag 공통 타입 + 헬퍼.

export type ItemBound = {
  dayId: number;
  idx: number;
  top: number; // window Y
  bottom: number;
};

export type DayBound = {
  // 아이템 영역 시작·끝 (Day 헤더 제외, "+ 장소 추가" 버튼 위까지)
  itemsTop: number;
  itemsBottom: number;
  // Day 박스 전체 (헤더 포함)
  boxTop: number;
  boxBottom: number;
};

export type DragState = {
  itemId: number;
  fromDayId: number;
  fromIdx: number;
  placeName: string;
  category: string | null;
};

export type DropTarget = { dayId: number; idx: number };

// finger Y (window 좌표) 와 캐시된 bounds 로 drop target 계산.
// - 어떤 Day box 안에 있는지: dayBounds 에서 boxTop ≤ Y ≤ boxBottom 인 항목
// - 그 Day 안에서의 idx: itemBounds 중 같은 dayId 들 중 finger 위/아래 비교
export function computeDropTarget(
  fingerY: number,
  itemBounds: Map<number, ItemBound>,
  dayBounds: Map<number, DayBound>,
): DropTarget | null {
  // 우선 Day box 안에 있는지.
  let inDayId: number | null = null;
  for (const [dayId, b] of dayBounds) {
    if (fingerY >= b.boxTop && fingerY <= b.boxBottom) {
      inDayId = dayId;
      break;
    }
  }
  if (inDayId == null) return null;

  // 해당 Day 의 items 중 finger 가 어느 슬롯에 들어갈지.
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
