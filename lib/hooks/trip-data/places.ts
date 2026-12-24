"use client";

import { mergeByTime } from "@/lib/time-order";
import { useTripMutation, useUndoDelete, definedOnly } from "./mutation-hooks";
import { makeOptimisticId, type TripDetail } from "./core";

type Place = TripDetail["places"][number];

function withoutPlace(trip: TripDetail, placeId: number): TripDetail {
  return {
    ...trip,
    places: trip.places.filter((p) => p.id !== placeId),
    days: trip.days.map((d) => ({ ...d, items: d.items.filter((it) => it.placeId !== placeId) })),
  };
}

// 시각과 함께 넣으면 그 시간 자리에 (서버와 같은 순서)
const byTime = (sort: boolean, items: TripDetail["days"][number]["items"]) =>
  sort ? mergeByTime(items.slice(-1), items.slice(0, -1)).map((it, order) => ({ ...it, order })) : items;

export function useCreatePlace(tripId: number) {
  // 임시 id 로 바로 보여 줌 (오프라인이면 대기열에 남았다가 연결되면 전송). dayId 가 있으면 서버가
  // 같은 요청에서 그 Day 끝에 넣으므로 화면에도 그 Day 끝에 임시 일정으로. 끝나면 재조회로 실제 id 로.
  return useTripMutation("createPlace", tripId, {
    errorTitle: "장소 추가 실패",
    optimistic: (trip, input) => {
      const placeId = input.tempId ?? makeOptimisticId();
      const place: Place = {
        id: placeId,
        name: input.name,
        alias: input.alias ?? null,
        address: input.address ?? null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        category: input.category ?? null,
        link: input.link ?? null,
        notes: input.notes ?? null,
        googlePlaceId: input.googlePlaceId ?? null,
      };
      return {
        ...trip,
        places: [place, ...trip.places],
        days: input.dayId
          ? trip.days.map((d) =>
              d.id === input.dayId
                ? {
                    ...d,
                    items: byTime(!!input.startTime, [
                      ...d.items,
                      {
                        id: input.itemTempId ?? makeOptimisticId(),
                        placeId,
                        order: (d.items.at(-1)?.order ?? -1) + 1,
                        startTime: input.startTime ?? null,
                        durationMin: null,
                        memo: null,
                        visitedAt: null,
                        rating: null,
                      },
                    ]),
                  }
                : d,
            )
          : trip.days,
      };
    },
  });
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
