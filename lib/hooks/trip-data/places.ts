"use client";

import { useTripMutation, useUndoDelete, definedOnly } from "./mutation-hooks";
import type { TripDetail } from "./core";

type Place = TripDetail["places"][number];

function withoutPlace(trip: TripDetail, placeId: number): TripDetail {
  return {
    ...trip,
    places: trip.places.filter((p) => p.id !== placeId),
    days: trip.days.map((d) => ({ ...d, items: d.items.filter((it) => it.placeId !== placeId) })),
  };
}

export function useCreatePlace(tripId: number) {
  // 서버가 id 를 정해야 Day 배치가 가능해서 낙관적 추가 없음 — 끝나면 재조회
  return useTripMutation("createPlace", tripId, { errorTitle: "장소 추가 실패" });
}

export function useUpdatePlace(tripId: number) {
  return useTripMutation("updatePlace", tripId, {
    errorTitle: "장소 수정 실패",
    optimistic: (trip, { id, ...patch }) => ({
      ...trip,
      places: trip.places.map((p) => (p.id === id ? ({ ...p, ...definedOnly(patch) } as Place) : p)),
    }),
  });
}

export function useDeletePlace(tripId: number) {
  return useTripMutation("deletePlace", tripId, {
    errorTitle: "삭제 실패",
    optimistic: (trip, id) => withoutPlace(trip, id),
  });
}

// 장소 삭제 + "되돌리기" — 장소와 그 장소가 들어 있던 Day 배치를 되살리고 서버 재확인.
const placeUndo = {
  find: (trip: TripDetail, id: number) => trip.places.find((p) => p.id === id),
  remove: withoutPlace,
  restore: (cur: TripDetail, removed: Place, prev: TripDetail): TripDetail => ({
    ...cur,
    places: [...cur.places, removed],
    days: cur.days.map((d) => {
      const before = prev.days.find((pd) => pd.id === d.id);
      return before ? { ...d, items: before.items } : d;
    }),
  }),
  title: (label: string) => `"${label}" 삭제됨`,
};

export function useDeletePlaceWithUndo(tripId: number) {
  const commit = useDeletePlace(tripId).mutate;
  return useUndoDelete(tripId, { ...placeUndo, commit, refetchOnUndo: true });
}
