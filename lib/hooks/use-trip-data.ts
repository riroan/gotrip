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
  checklists: Array<{
    id: number;
    text: string;
    category: string | null;
    done: boolean;
    order: number;
  }>;
  bookings: Array<{
    id: number;
    kind: string;
    title: string;
    startAt: string;
    endAt: string | null;
    location: string | null;
    code: string | null;
    notes: string | null;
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
  const mut = useMutation({
    mutationFn: async (layout: TripLayout) => {
      const res = await fetch(`/api/trips/${tripId}/layout`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(layout),
      });
      if (!res.ok)
        throw new Error(
          (await res.json().catch(() => null))?.error ?? "layout failed",
        );
      return layout;
    },
    onMutate: async (layout) => {
      // 실패 시 재시도 버튼을 위해 이전 스냅샷 저장 (비록 onSettled 에서 invalidate 하지만
      // 재시도 시에는 현재 클라이언트 낙관적 상태가 유지되어야 함)
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      return { prev, layout };
    },
    onError: (err, vars, ctx) => {
      // 서버 진실로 먼저 롤백 (invalidate 로)
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
      show({
        variant: "error",
        title: "드래그 저장 실패",
        description: String(err.message ?? err),
        action: {
          label: "재시도",
          onClick: () => {
            // 이전에 보냈던 layout 으로 다시 시도
            // 낙관적 업데이트는 안 함 (이미 실패가 표시된 상태 → 사용자가 한번 더 의지)
            mut.mutate(ctx?.layout ?? vars);
          },
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
    },
  });
  return mut;
}

// ---- Checklist mutations ----

export type ChecklistInput = {
  text: string;
  category?: string | null;
};

let _tmpChecklistId = -1;

export function useCreateChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (input: ChecklistInput) => {
      const res = await fetch(`/api/checklist`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, tripId }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "create failed");
      return (await res.json()) as TripDetail["checklists"][number];
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        const nextOrder =
          prev.checklists.reduce((m, c) => Math.max(m, c.order), -1) + 1;
        const tmp: TripDetail["checklists"][number] = {
          id: _tmpChecklistId--,
          text: input.text,
          category: input.category ?? null,
          done: false,
          order: nextOrder,
        };
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          checklists: [...prev.checklists, tmp],
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "체크리스트 추가 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

export function useUpdateChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async ({
      id,
      ...patch
    }: {
      id: number;
      text?: string;
      category?: string | null;
      done?: boolean;
    }) => {
      const res = await fetch(`/api/checklist/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "update failed");
      return (await res.json()) as TripDetail["checklists"][number];
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          checklists: prev.checklists.map((c) =>
            c.id === id ? { ...c, ...patch } : c,
          ),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "체크리스트 저장 실패", description: String(err.message ?? err) });
    },
    // toggle 깜빡임 방지 — 서버 진실 재확인 안 함.
  });
}

export function useDeleteChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/checklist/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "delete failed");
      return id;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          checklists: prev.checklists.filter((c) => c.id !== id),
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

// ---- Booking mutations ----

export type BookingKind = "flight" | "stay" | "transport";

export type BookingInput = {
  kind: BookingKind;
  title: string;
  startAt: string; // ISO
  endAt?: string | null;
  location?: string | null;
  code?: string | null;
  notes?: string | null;
};

let _tmpBookingId = -1_000_000;

export function useCreateBooking(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (input: BookingInput) => {
      const res = await fetch(`/api/booking`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, tripId }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "create failed");
      return (await res.json()) as TripDetail["bookings"][number];
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        const tmp: TripDetail["bookings"][number] = {
          id: _tmpBookingId--,
          kind: input.kind,
          title: input.title,
          startAt: input.startAt,
          endAt: input.endAt ?? null,
          location: input.location ?? null,
          code: input.code ?? null,
          notes: input.notes ?? null,
        };
        const merged = [...prev.bookings, tmp].sort((a, b) =>
          a.startAt.localeCompare(b.startAt),
        );
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          bookings: merged,
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "예약 추가 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

export function useUpdateBooking(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async ({
      id,
      ...patch
    }: { id: number } & Partial<BookingInput>) => {
      const res = await fetch(`/api/booking/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "update failed");
      return (await res.json()) as TripDetail["bookings"][number];
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        const next = prev.bookings
          .map((b) => (b.id === id ? { ...b, ...patch } : b))
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          bookings: next,
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "예약 저장 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

export function useDeleteBooking(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/booking/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "delete failed");
      return id;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          bookings: prev.bookings.filter((b) => b.id !== id),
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
