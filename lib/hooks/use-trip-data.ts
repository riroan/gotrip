"use client";

// Trip 상세 데이터 형태. 서버가 getTripById 로 준 것을 그대로 캐시.
// dnd-kit 작업 중에는 TanStack Query 캐시가 진실 원천.
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { TripLayout } from "@/lib/schemas/layout";
import type { PlaceCreateInput, PlaceUpdateInput } from "@/lib/schemas/place";
import { useToast } from "@/lib/toast";

export type TripDetail = {
  id: number;
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
  coverColor: string | null;
  notes: string | null;
  days: Array<{
    id: number;
    date: string;
    order: number;
    notes: string | null;
    items: Array<{
      id: number;
      placeId: number;
      order: number;
      startTime: string | null;
      durationMin: number | null;
      memo: string | null;
    }>;
  }>;
  places: Array<{
    id: number;
    name: string;
    address: string | null;
    lat: number | null;
    lng: number | null;
    category: string | null;
    link: string | null;
    notes: string | null;
    googlePlaceId: string | null;
  }>;
};

export const tripKey = (id: number) => ["trip", id] as const;

export function useTripData(tripId: number, initial: TripDetail) {
  return useQuery({
    queryKey: tripKey(tripId),
    queryFn: async () => {
      const res = await fetch(`/api/trips/${tripId}`);
      if (!res.ok) throw new Error("trip fetch failed");
      return (await res.json()) as TripDetail;
    },
    initialData: initial,
    staleTime: 1000 * 30,
  });
}

// ---- Place mutations ----

export function useCreatePlace(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (input: Omit<PlaceCreateInput, "tripId">) => {
      const res = await fetch(`/api/places`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, tripId }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "create failed");
      return (await res.json()) as TripDetail["places"][number];
    },
    onError: (err) => {
      show({ variant: "error", title: "장소 추가 실패", description: String(err.message ?? err) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
    },
  });
}

export function useUpdatePlace(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...input }: { id: number } & PlaceUpdateInput) => {
      const res = await fetch(`/api/places/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "update failed");
      return (await res.json()) as TripDetail["places"][number];
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          places: prev.places.map((p) =>
            p.id === id
              ? ({
                  ...p,
                  ...Object.fromEntries(
                    Object.entries(patch).filter(([, v]) => v !== undefined),
                  ),
                } as TripDetail["places"][number])
              : p,
          ),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "장소 수정 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

export function useDeletePlace(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/places/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "delete failed");
      return id;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          places: prev.places.filter((p) => p.id !== id),
          days: prev.days.map((d) => ({
            ...d,
            items: d.items.filter((it) => it.placeId !== id),
          })),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "삭제 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// ---- DayItem 시간·메모 편집 ----

export function useUpdateDayItem(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async ({
      id,
      startTime,
      durationMin,
      memo,
    }: {
      id: number;
      startTime?: string | null;
      durationMin?: number | null;
      memo?: string | null;
    }) => {
      const res = await fetch(`/api/day-items/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ startTime, durationMin, memo }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "update failed");
      return res.json();
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          days: prev.days.map((d) => ({
            ...d,
            items: d.items.map((it) =>
              it.id === id
                ? {
                    ...it,
                    ...Object.fromEntries(
                      Object.entries(patch).filter(([, v]) => v !== undefined),
                    ),
                  }
                : it,
            ),
          })),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "시간·메모 저장 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// ---- Layout mutation (드래그·재배치) ----

export function useLayoutMutation(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (layout: TripLayout) => {
      const res = await fetch(`/api/trips/${tripId}/layout`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(layout),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "layout failed");
      return layout;
    },
    // 낙관적 업데이트는 드래그 시점에 이미 setQueryData 로 반영된 상태.
    // 여기서는 롤백 훅만.
    onError: (err, _vars, _ctx) => {
      show({
        variant: "error",
        title: "저장 실패, 복구 중",
        description: String(err.message ?? err),
      });
      // 서버 진실로 돌리려면 invalidate
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}
