"use client";

// Plan/Today 의 Day 조작 — 옮기기·일정에서 빼기·동선 정리·시간순 정렬·배치·방문/별점.
// 캐시를 낙관적으로 바꾸고 layout API 로 반영, 되돌리기 토스트 제공. (plan-view.tsx 에서 분리)
import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  tripKey,
  useRemoveDayItem,
  useUpdateDayItem,
  type TripDetail,
  type useLayoutMutation,
} from "@/lib/hooks/use-trip-data";
import { useToast } from "@/lib/toast";
import { optimizeRoute, routeLengthKm } from "@/lib/route-order";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";
import { sortByTime, suggestStartTime } from "@/lib/time-order";
import { haptic } from "@/lib/haptic";
import { toLayout } from "@/lib/trip-layout";

export function usePlanActions(
  trip: TripDetail,
  placeById: Map<number, TripDetail["places"][number]>,
  layoutMut: ReturnType<typeof useLayoutMutation>,
) {
  const qc = useQueryClient();
  const updateDayItemMut = useUpdateDayItem(trip.id);

  // 여행 기록 v2 — recordMode (Today 탭) 일 때만 호출됨.
  // visited 토글: 현재 visitedAt 값 보고 null ↔ now ISO 문자열 swap.
  const onToggleVisited = useCallback(
    (itemId: number) => {
      const item = trip.days
        .flatMap((d) => d.items)
        .find((it) => it.id === itemId);
      if (!item) return;
      haptic();
      updateDayItemMut.mutate({
        id: itemId,
        visitedAt: item.visitedAt == null ? new Date().toISOString() : null,
      });
    },
    [trip, updateDayItemMut],
  );
  // 편집 시트의 "다른 날로 옮기기" — 해당 Day 끝으로 이동 (드래그가 힘든 긴 목록용).
  const { show } = useToast();

  // 지정한 Day 들의 항목 배열을 스냅샷 시점으로 되돌림 (되돌리기용) — 현재 캐시의 최신 항목 값 유지.
  const restoreDays = useCallback(
    (snapshot: TripDetail["days"]) => {
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      const next = structuredClone(cur) as TripDetail;
      const latest = new Map(next.days.flatMap((d) => d.items).map((it) => [it.id, it]));
      for (const snap of snapshot) {
        const d = next.days.find((x) => x.id === snap.id);
        if (!d) continue;
        d.items = snap.items.map((it, i) => ({ ...(latest.get(it.id) ?? it), order: i }));
      }
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
    },
    [trip, qc, layoutMut],
  );

  // 편집 시트의 "다른 날로 옮기기" — 해당 Day 끝으로 이동 (드래그가 힘든 긴 목록용) + 되돌리기.
  const moveItemToDay = useCallback(
    (itemId: number, dayId: number) => {
      const next = structuredClone(trip) as TripDetail;
      const from = next.days.find((d) => d.items.some((it) => it.id === itemId));
      const to = next.days.find((d) => d.id === dayId);
      if (!from || !to || from.id === to.id) return;
      const snapshot = trip.days.filter((d) => d.id === from.id || d.id === to.id);
      const item = from.items.find((it) => it.id === itemId)!;
      from.items = from.items.filter((it) => it.id !== itemId);
      from.items.forEach((it, i) => (it.order = i));
      to.items.push({ ...item, order: to.items.length });
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
      const toIdx = next.days.findIndex((d) => d.id === dayId);
      show({
        variant: "success",
        title: `Day ${toIdx + 1} 로 옮겼어`,
        action: { label: "되돌리기", onClick: () => restoreDays(snapshot) },
      });
    },
    [trip, qc, layoutMut, show, restoreDays],
  );

  // 두 Day 의 일정을 통째로 맞바꿈 — 비 예보 날의 야외 일정을 맑은 날로 (되돌리기).
  const swapDays = useCallback(
    (aId: number, bId: number) => {
      const next = structuredClone(trip) as TripDetail;
      const a = next.days.find((d) => d.id === aId);
      const b = next.days.find((d) => d.id === bId);
      if (!a || !b || a.id === b.id) return;
      const snapshot = trip.days.filter((d) => d.id === aId || d.id === bId);
      [a.items, b.items] = [b.items, a.items];
      a.items.forEach((it, i) => (it.order = i));
      b.items.forEach((it, i) => (it.order = i));
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
      haptic();
      show({
        variant: "success",
        title: `Day ${next.days.indexOf(a) + 1} ↔ Day ${next.days.indexOf(b) + 1} 일정 바꿨어`,
        action: { label: "되돌리기", onClick: () => restoreDays(snapshot) },
      });
    },
    [trip, qc, layoutMut, show, restoreDays],
  );

  // "일정에서 빼기" — 바로 숨기고 되돌리기 토스트, 닫힐 때 서버 삭제 (다른 삭제와 같은 패턴).
  const removeDayItemMut = useRemoveDayItem(trip.id);
  const removeMutate = removeDayItemMut.mutate;
  const removeFromDay = useCallback(
    (itemId: number, title = "일정에서 뺐어 (날짜 미정으로)") => {
      const day = trip.days.find((d) => d.items.some((it) => it.id === itemId));
      if (!day) return;
      const snapshot = [day];
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      qc.setQueryData<TripDetail>(tripKey(trip.id), {
        ...cur,
        days: cur.days.map((d) => ({ ...d, items: d.items.filter((it) => it.id !== itemId) })),
      });
      let undone = false;
      show({
        variant: "info",
        title,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            const c = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
            qc.setQueryData<TripDetail>(tripKey(trip.id), {
              ...c,
              days: c.days.map((d) => (d.id === day.id ? { ...d, items: snapshot[0].items } : d)),
            });
          },
        },
        onClose: () => {
          if (!undone) removeMutate(itemId);
        },
      });
    },
    [trip, qc, show, removeMutate],
  );

  // Day 의 항목 순서를 통째로 교체 (현재 캐시 기준, 그 사이 바뀐 항목은 유지) + 서버 반영.
  const reorderDay = useCallback(
    (dayId: number, items: TripDetail["days"][number]["items"]) => {
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      const next = structuredClone(cur) as TripDetail;
      const d = next.days.find((x) => x.id === dayId);
      if (!d) return;
      const byId = new Map(d.items.map((it) => [it.id, it]));
      d.items = items
        .map((it) => byId.get(it.id))
        .filter((it): it is NonNullable<typeof it> => !!it)
        .map((it, i) => ({ ...it, order: i }));
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
    },
    [trip, qc, layoutMut],
  );

  // 하루 동선 정리 (Wanderlog "Optimize route") — 첫 장소 고정, 가까운 순 + 2-opt.
  // 시간이 정해진 일정이 있으면 순서가 시간과 어긋날 수 있어 토스트로 알리고, 되돌리기 제공.
  const optimizeDay = useCallback(
    (dayId: number) => {
      const day = trip.days.find((d) => d.id === dayId);
      if (!day) return;
      const pos = (it: TripDetail["days"][number]["items"][number]) => {
        const p = placeById.get(it.placeId);
        return { lat: p?.lat ?? null, lng: p?.lng ?? null };
      };
      const beforeKm = routeLengthKm(day.items, pos);
      const ordered = optimizeRoute(day.items, pos);
      const afterKm = routeLengthKm(ordered, pos);
      if (beforeKm - afterKm < Math.max(0.05, beforeKm * 0.03)) {
        show({ variant: "info", title: "이미 효율적인 순서야", description: `총 ${formatKm(beforeKm)}` });
        return;
      }
      const apply = (items: typeof day.items) => reorderDay(dayId, items);
      const original = day.items;
      apply(ordered);
      const timed = day.items.some((it) => it.startTime);
      show({
        variant: "success",
        title: `동선 정리 · ${formatKm(beforeKm)} → ${formatKm(afterKm)}`,
        description: timed ? "시간이 정해진 일정은 순서와 맞는지 확인해줘" : undefined,
        duration: 6000,
        action: { label: "되돌리기", onClick: () => apply(original) },
      });
    },
    [trip, placeById, reorderDay, show],
  );

  // 시간 순서가 뒤바뀐 Day → 시간 있는 항목만 시각순으로 (시간 없는 항목은 제자리) + 되돌리기.
  const sortDayByTime = useCallback(
    (dayId: number) => {
      const day = trip.days.find((d) => d.id === dayId);
      if (!day) return;
      const original = day.items;
      reorderDay(dayId, sortByTime(day.items));
      show({
        variant: "success",
        title: "시간순으로 정렬했어",
        action: { label: "되돌리기", onClick: () => reorderDay(dayId, original) },
      });
    },
    [trip, reorderDay, show],
  );

  // 편집 시트의 시작 시각 제안: 같은 Day 직전 일정 끝 + 이동(도보) 시간.
  const suggestedStartFor = (itemId: number): string | null => {
    for (const d of trip.days) {
      const i = d.items.findIndex((it) => it.id === itemId);
      if (i <= 0) continue;
      const prev = d.items[i - 1];
      const a = placeById.get(prev.placeId);
      const b = placeById.get(d.items[i].placeId);
      const km = a && b ? haversineKm(a, b) : null;
      return suggestStartTime(prev, km != null ? walkMinutes(km) : null);
    }
    return null;
  };

  // 어느 Day 에도 배치되지 않은 장소들.
  const unassignedPlaces = useMemo(() => {
    const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
    return trip.places.filter((p) => !assigned.has(p.id));
  }, [trip]);
  // 배치 안 된 장소를 해당 Day 끝으로 — 장소 추가 흐름과 같은 layout 패치(새 DayItem 생성).
  const assignToDay = useCallback(
    (placeId: number, dayId: number, startTime: string | null = null) => {
      const next = structuredClone(trip) as TripDetail;
      const day = next.days.find((d) => d.id === dayId);
      if (!day) return;
      day.items.push({
        id: -Date.now(), // 서버 응답 후 invalidate 로 실제 id 로 교체
        placeId,
        order: day.items.length,
        startTime, // '예약한 날' 로 보낼 땐 예약 시각
        durationMin: null,
        memo: null,
        visitedAt: null,
        rating: null,
      });
      qc.setQueryData(tripKey(trip.id), next);
      const saved = layoutMut.mutateAsync(toLayout(next)).catch(() => null); // 실패 토스트는 훅이 띄움
      haptic();
      // 30일 목록에서 옆 날을 잘못 누르기 쉬움 — 어느 날에 들어갔는지 알리고 되돌리기
      show({
        variant: "success",
        title: `Day ${next.days.indexOf(day) + 1} 에 넣었어`,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: async () => {
            const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
            qc.setQueryData<TripDetail>(tripKey(trip.id), {
              ...cur,
              days: cur.days.map((d) => (d.id === dayId ? { ...d, items: d.items.filter((it) => it.placeId !== placeId) } : d)),
            });
            // layout 저장은 빠진 항목을 지우지 않음 — 저장이 끝나 진짜 id 가 생기면 그 항목을 뺌
            await saved;
            await qc.refetchQueries({ queryKey: tripKey(trip.id) });
            const it = qc
              .getQueryData<TripDetail>(tripKey(trip.id))
              ?.days.find((d) => d.id === dayId)
              ?.items.find((x) => x.placeId === placeId);
            if (it) removeMutate(it.id);
          },
        },
      });
    },
    [trip, qc, layoutMut, show, removeMutate],
  );

  // 별점 set — visited 가 아니면 자동 visited 처리도 같이 (UI 상 별점 자체가 visited 일 때만 노출됨)
  const onSetRating = useCallback(
    (itemId: number, rating: number | null) => {
      haptic();
      updateDayItemMut.mutate({ id: itemId, rating });
    },
    [updateDayItemMut],
  );

  return {
    onToggleVisited,
    onSetRating,
    moveItemToDay,
    swapDays,
    removeFromDay,
    optimizeDay,
    sortDayByTime,
    suggestedStartFor,
    unassignedPlaces,
    assignToDay,
  };
}
