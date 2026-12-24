import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { haptic } from "@/lib/haptic";
import { makeOptimisticId, savedItemId, tripKey, useLayoutMutation, useRemoveDayItem, type TripDetail } from "@/lib/hooks/use-trip-data";
import { mergeByTime } from "@/lib/time-order";
import { useToast } from "@/lib/toast";
import { toLayout } from "@/lib/trip-layout";

/** 여러 곳을 여러 날에 한꺼번에 넣기 (되돌리기 포함) — '빈 날에 나눠 넣기' */
export function useAssignMany(trip: TripDetail, shared?: ReturnType<typeof useLayoutMutation>) {
  const qc = useQueryClient();
  const own = useLayoutMutation(trip.id);
  const layoutMut = shared ?? own;
  const { mutate: removeMutate } = useRemoveDayItem(trip.id);
  const { show } = useToast();
  return useCallback(
    (list: { placeId: number; dayId: number; startTime: string | null }[], quiet = false) => {
      if (list.length === 0) return;
      const next = structuredClone(trip) as TripDetail;
      const tempIds: number[] = [];
      for (const { placeId, dayId, startTime } of list) {
        const day = next.days.find((d) => d.id === dayId);
        if (!day) continue;
        // 지난 날에 넣었다 못 간 곳이면 그때 적은 메모·소요도 같이
        const was = trip.days.slice(0, trip.days.findIndex((d) => d.id === dayId)).flatMap((d) => d.items).findLast((it) => it.placeId === placeId && !it.visitedAt);
        const id = makeOptimisticId();
        tempIds.push(id);
        const it = { id, placeId, order: day.items.length, startTime, durationMin: was?.durationMin ?? null, memo: was?.memo ?? null, visitedAt: null, rating: null };
        day.items = startTime ? mergeByTime([it], day.items) : [...day.items, it];
        day.items.forEach((it, i) => (it.order = i));
      }
      qc.setQueryData(tripKey(trip.id), next);
      const saved = layoutMut.mutateAsync(toLayout(next)).catch(() => null);
      haptic();
      const undo = async () => {
        const gone = (id: number) => tempIds.some((t) => id === t || id === savedItemId(t));
        const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
        qc.setQueryData<TripDetail>(tripKey(trip.id), {
          ...cur,
          days: cur.days.map((d) => ({ ...d, items: d.items.filter((it) => !gone(it.id)) })),
        });
        await saved;
        for (const t of tempIds) {
          const id = savedItemId(t);
          if (id) removeMutate(id);
        }
      };
      // quiet: 부르는 쪽이 자기 토스트에 묶어 되돌림
      if (quiet) return undo;
      show({
        variant: "success",
        title: `${tempIds.length}곳을 ${new Set(list.map((x) => x.dayId)).size}일에 나눠 넣었어`,
        duration: 8000,
        action: {
          label: "되돌리기",
          onClick: undo,
        },
      });
    },
    [trip, qc, layoutMut, show, removeMutate],
  );
}
