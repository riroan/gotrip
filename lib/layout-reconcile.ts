// PATCH /api/trips/[id]/layout 의 핵심 로직 — 테스트 가능하도록 route 에서 분리.
import type { TripLayout } from "@/lib/schemas/layout";

type LayoutItem = TripLayout["days"][number]["items"][number];
export type SanitizedDay = { dayId: number; items: LayoutItem[] };

// 항목 정리:
// - id 가 이 Trip 의 DayItem 이 아니면 무시. 다른 Trip(다른 사용자)의 DayItem 을 id 로
//   지정해 끌어오는 것을 막고, 다른 기기에서 이미 삭제된 항목이 오래된 layout(오프라인
//   대기열 재전송 등)으로 되살아나거나 요청 전체가 실패하는 것도 막음.
// - 장소가 이 Trip 것이 아니면(삭제됐거나 남의 것) 무시.
// - 같은 id 가 중복되면 첫 번째만.
// (Day 소속 검증은 호출 측에서 400 으로 처리.)
export function sanitizeLayout(
  layout: TripLayout,
  trip: { placeIds: Set<number>; itemIds: Set<number> },
): SanitizedDay[] {
  const seen = new Set<number>();
  return layout.days.map((d) => ({
    dayId: d.dayId,
    items: d.items.filter((it) => {
      if (!trip.placeIds.has(it.placeId)) return false;
      if (it.id === undefined) return true;
      if (!trip.itemIds.has(it.id) || seen.has(it.id)) return false;
      seen.add(it.id);
      return true;
    }),
  }));
}

// Prisma 트랜잭션 클라이언트 중 여기서 쓰는 부분만.
export type LayoutTx = {
  dayItem: {
    findMany(args: {
      where: { dayId: { in: number[] } };
      select: { id: true; dayId: true };
    }): Promise<Array<{ id: number; dayId: number }>>;
    update(args: {
      where: { id: number };
      data: { dayId?: number; order: number };
    }): Promise<unknown>;
    create(args: {
      data: {
        dayId: number;
        placeId: number;
        order: number;
        startTime: string | null;
        durationMin: number | null;
        memo: string | null;
      };
    }): Promise<{ id: number }>;
  };
};

/** 새로 만든 항목의 임시 id → 진짜 id */
export type CreatedItem = { tempId: number; id: number };

export async function reconcileLayout(tx: LayoutTx, days: SanitizedDay[]): Promise<CreatedItem[]> {
  const created: CreatedItem[] = [];
  // Phase 1: 영향받는 Day들의 기존 DayItem order 를 -id 로 임시 변환
  // (unique([dayId, order]) 충돌 피하려고).
  const existing = await tx.dayItem.findMany({
    where: { dayId: { in: days.map((d) => d.dayId) } },
    select: { id: true, dayId: true },
  });
  for (const row of existing) {
    // 반드시 unique (id > 0 이므로 -id 도 unique)
    await tx.dayItem.update({ where: { id: row.id }, data: { order: -row.id } });
  }

  // Phase 2: 클라이언트 의도대로 배치
  // - 기존 항목(id 있음): 위치(dayId·order)만 변경. 시간·소요·메모는 건드리지 않음 —
  //   layout 은 그 시점 화면 스냅샷이라, 다른 기기에서 그 사이 고친 값을 덮어쓰게 됨.
  //   시간·메모 편집은 PATCH /api/day-items/[id] 가 전담.
  // - 새 항목(id 없음): 생성 (장소 추가 흐름). 이때만 시간·메모 초기값 사용.
  const placed = new Set<number>();
  const countByDay = new Map<number, number>();
  for (const d of days) {
    for (let order = 0; order < d.items.length; order += 1) {
      const it = d.items[order];
      if (it.id) {
        placed.add(it.id);
        await tx.dayItem.update({ where: { id: it.id }, data: { dayId: d.dayId, order } });
      } else {
        const row = await tx.dayItem.create({
          data: {
            dayId: d.dayId,
            placeId: it.placeId,
            order,
            startTime: it.startTime ?? null,
            durationMin: it.durationMin ?? null,
            memo: it.memo ?? null,
          },
        });
        if (it.tempId != null) created.push({ tempId: it.tempId, id: row.id });
      }
    }
    countByDay.set(d.dayId, d.items.length);
  }

  // layout 에 없는 기존 항목은 삭제하지 않고 원래 Day 맨 뒤로 보존.
  // 오래된 스냅샷(다른 기기에서 그 사이 추가된 항목을 모르는 layout)이 데이터를 지우지
  // 않게. 클라이언트의 의도적 삭제는 Place 삭제(cascade)로만 일어남.
  for (const row of existing) {
    if (placed.has(row.id)) continue;
    const order = countByDay.get(row.dayId) ?? 0;
    countByDay.set(row.dayId, order + 1);
    await tx.dayItem.update({ where: { id: row.id }, data: { order } });
  }
  return created;
}
