"use client";

// Plan/Today 의 Day 조작 — 옮기기·일정에서 빼기·동선 정리·시간순 정렬·배치·방문/별점.
// 캐시를 낙관적으로 바꾸고 layout API 로 반영, 되돌리기 토스트 제공. (plan-view.tsx 에서 분리)
import { formatDayMarker } from "@/lib/trip-helpers";
import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  hideUntilSent,
  makeOptimisticId,
  savedItemId,
  tripKey,
  useRemoveDayItem,
  useUpdateDayItem,
  useUpdateDayTitle,
  type TripDetail,
  type useLayoutMutation,
} from "@/lib/hooks/use-trip-data";
import { useToast } from "@/lib/toast";
import { optimizeRoute, routeLengthKm } from "@/lib/route-order";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";
import { mergeByTime, sortByTime, suggestStartTime } from "@/lib/time-order";
import { haptic } from "@/lib/haptic";
import { placeLabel } from "@/lib/place-label";
import { restoreItems, toLayout } from "@/lib/trip-layout";
import { delayRest, fillStartTimes, pushDays, pushTitles, travelMinutes } from "@/lib/day-plan";
import { closedOn } from "@/lib/weekday-notes";
import { bookingEventsOn, reservedFor, wallClockNow } from "@/lib/booking-time";

export function usePlanActions(
  trip: TripDetail,
  placeById: Map<number, TripDetail["places"][number]>,
  layoutMut: ReturnType<typeof useLayoutMutation>,
) {
  const qc = useQueryClient();
  const updateDayItemMut = useUpdateDayItem(trip.id);
  const setTitle = useUpdateDayTitle(trip.id).mutate;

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

  // 지난 날 ⋯ 메뉴 — 며칠 치를 한꺼번에 정리할 때
  const onAllVisited = useCallback(
    (dayId: number) => {
      const ids = (trip.days.find((d) => d.id === dayId)?.items ?? []).filter((it) => !it.visitedAt).map((it) => it.id);
      if (ids.length === 0) return;
      const at = new Date().toISOString();
      ids.forEach((id) => updateDayItemMut.mutate({ id, visitedAt: at }));
      haptic();
      show({
        variant: "success",
        title: `${ids.length}곳 다녀온 걸로 했어`,
        action: { label: "되돌리기", onClick: () => ids.forEach((id) => updateDayItemMut.mutate({ id, visitedAt: null })) },
      });
    },
    [trip, updateDayItemMut, show],
  );

  // 지정한 Day 들의 항목 배열을 스냅샷 시점으로 되돌림 (되돌리기용) — 현재 캐시의 최신 항목 값 유지.
  const restoreDays = useCallback(
    (snapshot: TripDetail["days"], ids?: Set<number>) => {
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      const next = { ...cur, days: restoreItems(cur.days, snapshot, ids) };
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
      // 하루 이름도 (맞바꾸기·미루기가 같이 옮겼으면)
      for (const snap of snapshot) {
        const d = next.days.find((x) => x.id === snap.id);
        if (d && (d.title ?? null) !== (snap.title ?? null)) setTitle({ id: d.id, title: snap.title ?? null });
      }
    },
    [trip, qc, layoutMut, setTitle],
  );

  // 편집 시트의 "다른 날로 옮기기" — 시각이 있으면 그 시각 자리로, 없으면 해당 Day 끝으로 + 되돌리기.
  const moveItemToDay = useCallback(
    (itemId: number, dayId: number, startTime?: string | null) => {
      const next = structuredClone(trip) as TripDetail;
      const from = next.days.find((d) => d.items.some((it) => it.id === itemId));
      const to = next.days.find((d) => d.id === dayId);
      if (!from || !to || from.id === to.id) return;
      const snapshot = trip.days.filter((d) => d.id === from.id || d.id === to.id);
      const item = from.items.find((it) => it.id === itemId)!;
      if (startTime !== undefined) item.startTime = startTime;
      from.items = from.items.filter((it) => it.id !== itemId);
      from.items.forEach((it, i) => (it.order = i));
      to.items = item.startTime ? mergeByTime([item], to.items) : [...to.items, item];
      to.items.forEach((it, i) => (it.order = i));
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
      const toIdx = next.days.findIndex((d) => d.id === dayId);
      show({
        variant: "success",
        title: `${formatDayMarker(to.date)}(Day ${toIdx + 1})로 옮겼어`,
        action: {
          label: "되돌리기",
          onClick: () => {
            restoreDays(snapshot, new Set([itemId]));
            // 옮기면서 시각도 고쳤으면 시각까지 원래대로
            const was = snapshot.flatMap((d) => d.items).find((it) => it.id === itemId)?.startTime ?? null;
            if (startTime !== undefined && startTime !== was) updateDayItemMut.mutate({ id: itemId, startTime: was });
          },
        },
      });
    },
    [trip, qc, layoutMut, show, restoreDays, updateDayItemMut],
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
      // "가마쿠라 당일치기" 라는 이름은 일정을 따라감
      const [ta, tb] = [a.title ?? null, b.title ?? null];
      if (ta !== tb) {
        setTitle({ id: a.id, title: tb });
        setTitle({ id: b.id, title: ta });
      }
      haptic();
      show({
        variant: "success",
        title: `Day ${next.days.indexOf(a) + 1} ↔ Day ${next.days.indexOf(b) + 1} 일정 바꿨어`,
        // 예약은 날짜가 정해져 있어 같이 안 옮겨짐
        description: [a, b].some((d) => bookingEventsOn(trip.bookings, d.date.slice(0, 10)).some((e) => e.booking.kind !== "stay"))
          ? "예약 날짜는 그대로야 — 시간 정해진 예약이 있는지 봐 줘"
          : undefined,
        action: { label: "되돌리기", onClick: () => restoreDays(snapshot) },
      });
    },
    [trip, qc, layoutMut, show, restoreDays, setTitle],
  );

  // 이 날부터 하루씩 뒤로 — 아파서 쉰 날·비로 못 간 날. 다음 빈 날까지만 밀리고 그 뒤는 그대로.
  const shiftFrom = useCallback(
    (dayId: number) => {
      const from = trip.days.findIndex((d) => d.id === dayId);
      const moved = pushDays(trip.days, from);
      if (moved.size === 0) return;
      const range = [...moved.keys()].sort((a, b) => a - b);
      if (range.some((i) => trip.days[i].items.some((it) => it.visitedAt))) {
        show({ variant: "info", title: "이미 다녀온 곳이 있어서 못 밀어", description: "뒤쪽 날에 다녀온 기록이 있어" });
        return;
      }
      const next = structuredClone(trip) as TripDetail;
      const snapshot = range.map((i) => trip.days[i]);
      for (const [i, items] of moved) next.days[i].items = items.map((it, order) => ({ ...it, order }));
      qc.setQueryData(tripKey(trip.id), next);
      layoutMut.mutate(toLayout(next));
      for (const [i, title] of pushTitles(trip.days, from)) setTitle({ id: trip.days[i].id, title });
      haptic();
      // 예약은 날짜가 정해져 있어 같이 안 밀림 (숙소 체크인·아웃은 일정과 별개라 빼고)
      const booked = range.some((i) => bookingEventsOn(trip.bookings, trip.days[i].date.slice(0, 10)).some((e) => e.booking.kind !== "stay"));
      // 밀어서 새로 휴무일에 걸린 곳
      const shut = [...moved].flatMap(([i, items]) =>
        items.flatMap((it) => {
          const p = placeById.get(it.placeId);
          return p && closedOn(p.notes, trip.days[i].date.slice(0, 10)) && !closedOn(p.notes, trip.days[i - 1].date.slice(0, 10)) ? [placeLabel(p)] : [];
        }),
      );
      show({
        variant: "success",
        title: range[range.length - 1] === from + 1 ? `Day ${from + 1} 일정을 Day ${from + 2} 로 미뤘어` : `Day ${from + 1}–${range[range.length - 1]} 일정을 하루씩 미뤘어`,
        description:
          [trip.days[range[range.length - 1]].items.length > 0 && `Day ${range[range.length - 1] + 1} 은 원래 있던 일정과 합쳐졌어`, shut.length > 0 && `${shut.slice(0, 2).join("·")}${shut.length > 2 ? ` 외 ${shut.length - 2}곳` : ""} 휴무일에 걸렸어`, booked && "예약 날짜는 그대로야 — 시간 정해진 예약이 있는지 봐 줘"]
            .filter(Boolean)
            .join(". ") || undefined,
        duration: 7000,
        action: { label: "되돌리기", onClick: () => restoreDays(snapshot) },
      });
    },
    [trip, placeById, qc, layoutMut, show, restoreDays, setTitle],
  );

  // 시각이 빈 일정에 시작 시각 채우기 — 앞 일정 끝 + 이동 시간 어림. 정해 둔 시각은 안 건드림.
  const itemMutate = updateDayItemMut.mutate;
  const fillTimes = useCallback(
    (dayId: number) => {
      const day = trip.days.find((d) => d.id === dayId);
      if (!day) return;
      const at = (i: number) => placeById.get(day.items[i].placeId);
      const now = wallClockNow(trip.timezone, new Date());
      const today = now?.slice(0, 10) === day.date.slice(0, 10);
      const times = fillStartTimes(
        day.items,
        (i) => {
          const a = at(i - 1);
          const b = at(i);
          return a && b ? travelMinutes(haversineKm(a, b)) : null;
        },
        undefined,
        today ? now?.slice(11, 16) : null,
      );
      const list = [...times];
      if (list.length === 0) {
        show({ variant: "info", title: "채울 자리가 없어", description: "정해 둔 시각 사이가 빠듯해" });
        return;
      }
      for (const [id, startTime] of list) itemMutate({ id, startTime });
      haptic();
      const left = day.items.filter((it) => !it.startTime && !(today && it.visitedAt)).length - list.length;
      show({
        variant: "success",
        title: `시작 시각 ${list.length}개 채웠어`,
        description: left > 0 ? `${left}개는 사이가 빠듯해서 비워 뒀어` : "이동 시간은 거리로 어림한 거야",
        duration: 6000,
        action: { label: "되돌리기", onClick: () => list.forEach(([id]) => itemMutate({ id, startTime: null })) },
      });
    },
    [trip, placeById, itemMutate, show],
  );

  // 늦잠·줄 서느라 밀렸을 때 — 남은 일정 시각을 30분씩 뒤로 (예약한 곳은 그 시각 그대로)
  const delayToday = useCallback(
    (dayId: number, minutes = 30) => {
      const day = trip.days.find((d) => d.id === dayId);
      const now = wallClockNow(trip.timezone, new Date())?.slice(11, 16);
      if (!day || !now) return;
      const booked = bookingEventsOn(trip.bookings, day.date.slice(0, 10)).map((e) => e.booking);
      const isFixed = (id: number) => {
        const p = placeById.get(day.items.find((it) => it.id === id)!.placeId);
        return reservedFor(booked, [p?.name, p?.alias]);
      };
      const list = [...delayRest(day.items, minutes, now, isFixed)];
      if (list.length === 0) {
        show({ variant: "info", title: "늦출 일정이 없어", description: "남은 일정에 시각이 없거나, 더 늦추면 예약 시각에 걸려" });
        return;
      }
      const before = new Map(day.items.map((it) => [it.id, it.startTime]));
      for (const [id, startTime] of list) itemMutate({ id, startTime });
      haptic();
      const kept = day.items.some((it) => it.startTime && !it.visitedAt && it.startTime > now && isFixed(it.id));
      show({
        variant: "success",
        title: `남은 ${list.length}곳을 ${minutes}분씩 늦췄어`,
        description: kept ? "예약한 곳은 시각 그대로야" : "더 늦으면 한 번 더 눌러",
        duration: 6000,
        action: { label: "되돌리기", onClick: () => list.forEach(([id]) => itemMutate({ id, startTime: before.get(id) ?? null })) },
      });
    },
    [trip, placeById, itemMutate, show],
  );

  // "일정에서 빼기" — 바로 숨기고 되돌리기 토스트, 닫힐 때 서버 삭제 (다른 삭제와 같은 패턴).
  const removeDayItemMut = useRemoveDayItem(trip.id);
  const removeMutate = removeDayItemMut.mutate;
  const removeFromDay = useCallback(
    (itemId: number, title = "일정에서 뺐어 (날짜 미정으로)") => {
      const day = trip.days.find((d) => d.items.some((it) => it.id === itemId));
      if (!day) return;
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      qc.setQueryData<TripDetail>(tripKey(trip.id), {
        ...cur,
        days: cur.days.map((d) => ({ ...d, items: d.items.filter((it) => it.id !== itemId) })),
      });
      const unhide = hideUntilSent(trip.id, (t) => ({ ...t, days: t.days.map((d) => ({ ...d, items: d.items.filter((it) => it.id !== itemId && it.id !== savedItemId(itemId)) })) }));
      let settled = false; // 되돌렸거나 서버로 보냄
      const commit = () => {
        if (settled) return;
        settled = true;
        document.removeEventListener("visibilitychange", onHide);
        removeMutate(itemId);
        unhide();
      };
      // 토스트(5초)가 닫히기 전에 앱을 내리면 삭제가 안 가서 다시 열 때 되살아났음 (useUndoDelete 와 같은 처리)
      function onHide() {
        if (document.visibilityState === "hidden") commit();
      }
      document.addEventListener("visibilitychange", onHide);
      show({
        variant: "info",
        title,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            const c = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
            // 이미 서버로 보냈으면(앱을 잠깐 내렸다 옴) 같은 자리에 새로 넣음
            const sent = settled;
            const back = { ...day.items.find((it) => it.id === itemId)!, ...(sent ? { id: makeOptimisticId() } : {}) };
            settled = true;
            unhide();
            document.removeEventListener("visibilitychange", onHide);
            // 뺀 것 하나만 원래 자리로 — 그 5초 사이 그 날에 넣은 것은 그대로
            const snap = { ...day, items: day.items.map((it) => (it.id === itemId ? back : it)) };
            const next = {
              ...c,
              days: restoreItems(c.days.map((d) => (d.id === day.id ? { ...d, items: [...d.items, back] } : d)), [snap], new Set([back.id])),
            };
            qc.setQueryData<TripDetail>(tripKey(trip.id), next);
            if (sent) layoutMut.mutate(toLayout(next));
          },
        },
        onClose: commit,
      });
    },
    [trip, qc, show, removeMutate, layoutMut],
  );

  // Day 의 항목 순서를 통째로 교체 (현재 캐시 기준, 그 사이 바뀐 항목은 유지) + 서버 반영.
  const reorderDay = useCallback(
    (dayId: number, items: TripDetail["days"][number]["items"]) => {
      const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
      const next = structuredClone(cur) as TripDetail;
      const d = next.days.find((x) => x.id === dayId);
      if (!d) return;
      const byId = new Map(d.items.map((it) => [it.id, it]));
      const listed = new Set(items.map((it) => it.id));
      // 되돌리기를 누르기 전에 새로 넣은 것은 끝에 그대로
      d.items = [...items.map((it) => byId.get(it.id)), ...d.items.filter((it) => !listed.has(it.id))]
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
    (placeId: number, dayId: number, startTime: string | null = null, index?: number, opts: { durationMin?: number | null; /** 토스트 없이 — 부른 쪽이 되돌리기를 보여 줌 */ quiet?: boolean } = {}) => {
      const tempId = makeOptimisticId();
      const next = structuredClone(trip) as TripDetail;
      const day = next.days.find((d) => d.id === dayId);
      if (!day) return;
      // index: 일정 사이 빈 시간에 끼워 넣기 (없으면 시각 자리, 시각도 없으면 맨 끝)
      const added = {
        id: tempId, // 서버 응답 후 invalidate 로 실제 id 로 교체
        placeId,
        order: day.items.length,
        startTime, // '예약한 날' 로 보낼 땐 예약 시각
        durationMin: opts.durationMin ?? null,
        memo: null,
        visitedAt: null,
        rating: null,
      };
      if (index == null && startTime) day.items = mergeByTime([added], day.items);
      else day.items.splice(index ?? day.items.length, 0, added);
      day.items.forEach((it, i) => (it.order = i));
      qc.setQueryData(tripKey(trip.id), next);
      const saved = layoutMut.mutateAsync(toLayout(next)).catch(() => null); // 실패 토스트는 훅이 띄움
      haptic();
      const undo = async () => {
        const cur = qc.getQueryData<TripDetail>(tripKey(trip.id)) ?? trip;
        qc.setQueryData<TripDetail>(tripKey(trip.id), {
          ...cur,
          days: cur.days.map((d) =>
            d.id === dayId ? { ...d, items: d.items.filter((it) => it.id !== tempId && it.id !== savedItemId(tempId)) } : d,
          ),
        });
        // layout 저장은 빠진 항목을 지우지 않음 — 저장이 끝나 진짜 id 가 생기면 그 항목을 뺌
        await saved;
        const id = savedItemId(tempId); // 같은 장소가 그날 또 있어도 방금 넣은 것만
        if (id) removeMutate(id);
      };
      // 30일 목록에서 옆 날을 잘못 누르기 쉬움 — 어느 날에 들어갔는지 알리고 되돌리기
      if (!opts.quiet)
        show({
          variant: "success",
          title: `Day ${next.days.indexOf(day) + 1} 에 넣었어`,
          duration: 5000,
          action: { label: "되돌리기", onClick: undo },
        });
      return undo;
    },
    [trip, qc, layoutMut, show, removeMutate],
  );

  // 날짜 미정 여러 곳을 여러 날에 한 번에 (나눠 넣기 시트). 예약 시각이 있으면 시간순 자리에.
  const assignMany = useCallback(
    (list: { placeId: number; dayId: number; startTime: string | null }[], quiet = false) => {
      if (list.length === 0) return;
      const next = structuredClone(trip) as TripDetail;
      const tempIds: number[] = [];
      for (const { placeId, dayId, startTime } of list) {
        const day = next.days.find((d) => d.id === dayId);
        if (!day) continue;
        const id = makeOptimisticId();
        tempIds.push(id);
        const it = { id, placeId, order: day.items.length, startTime, durationMin: null, memo: null, visitedAt: null, rating: null };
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
    onAllVisited,
    onSetRating,
    moveItemToDay,
    swapDays,
    shiftFrom,
    fillTimes,
    delayToday,
    removeFromDay,
    optimizeDay,
    sortDayByTime,
    suggestedStartFor,
    unassignedPlaces,
    assignToDay,
    assignMany,
  };
}
