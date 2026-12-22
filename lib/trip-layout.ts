// 캐시의 trip 상태 → layout API 페이로드 (음수 id = 아직 서버에 없는 낙관적 항목 → 생성).
import type { TripLayout, DayItemLayout } from "@/lib/schemas/layout";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

export function toLayout(trip: Pick<TripDetail, "days">): TripLayout {
  return {
    days: trip.days.map((d) => ({
      dayId: d.id,
      items: d.items.map<DayItemLayout>((it) => ({
        id: it.id > 0 ? it.id : undefined,
        tempId: it.id < 0 ? it.id : undefined,
        placeId: it.placeId,
        startTime: it.startTime,
        durationMin: it.durationMin,
        memo: it.memo,
      })),
    })),
  };
}
