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

type Items<I> = { id: number; items: I[] };

/**
 * 되돌리기 — 옮긴 항목(ids, 안 주면 snapshot 의 전부)만 원래 날·원래 자리로. 그 사이 바뀐 것은 그대로 둠:
 * snapshot 밖의 날로 또 옮긴 것, 지운 것, 새로 넣은 것. (예전엔 날을 통째로 옛 목록으로 바꿔, 연달아 두 곳을
 * 미루고 첫 번째를 되돌리면 두 번째도 같이 돌아와 두 날에 겹쳐 보였음)
 */
export function restoreItems<I extends { id: number; order: number }, D extends Items<I>>(days: D[], snapshot: Items<{ id: number }>[], ids?: Set<number>): D[] {
  const snapDays = new Set(snapshot.map((d) => d.id));
  const now = new Map(days.filter((d) => snapDays.has(d.id)).flatMap((d) => d.items.map((it) => [it.id, it] as const)));
  const back = new Set(snapshot.flatMap((d) => d.items.map((it) => it.id)).filter((id) => now.has(id) && (!ids || ids.has(id))));
  return days.map((d) => {
    const snap = snapshot.find((s) => s.id === d.id);
    if (!snap) return d;
    const list = d.items.filter((it) => !back.has(it.id));
    snap.items.forEach((s, i) => {
      if (!back.has(s.id)) return;
      // 원래 바로 앞에 있던 것 뒤에 (그게 없어졌으면 그 앞의 것)
      let at = -1;
      for (let j = i - 1; j >= 0 && at < 0; j--) at = list.findIndex((it) => it.id === snap.items[j].id);
      list.splice(at + 1, 0, now.get(s.id)!);
    });
    return { ...d, items: list.map((it, order) => ({ ...it, order })) };
  });
}
