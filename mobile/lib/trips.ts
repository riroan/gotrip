// 트립 리스트 / 상세 데이터 훅. 웹 lib/hooks/use-trip-data.ts 의 RN 포트.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export type TripSummary = {
  id: number;
  title: string;
  startDate: string; // ISO
  endDate: string; // ISO
  coverColor: string | null;
  timezone: string;
  placesCount: number;
};

export const tripsKey = ["trips"] as const;

export function useTrips() {
  return useQuery({
    queryKey: tripsKey,
    queryFn: () => api<TripSummary[]>("/api/trips"),
    staleTime: 30_000,
  });
}

export type CreateTripInput = {
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timezone: string;
  coverColor?: string | null;
};

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTripInput) =>
      api<TripSummary>("/api/trips", { method: "POST", body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripsKey });
    },
  });
}

export function useDeleteTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api(`/api/trips/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripsKey });
    },
  });
}

// ─── 상세 ──────────────────────────────────────────────────
// 웹 lib/hooks/use-trip-data.ts 의 TripDetail 과 동일 형태.

export type TripPlace = {
  id: number;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  category: string | null;
  link: string | null;
  notes: string | null;
  googlePlaceId: string | null;
};

export type TripDayItem = {
  id: number;
  placeId: number;
  order: number;
  startTime: string | null;
  durationMin: number | null;
  memo: string | null;
};

export type TripDay = {
  id: number;
  date: string;
  order: number;
  notes: string | null;
  items: TripDayItem[];
};

export type TripDetail = {
  id: number;
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
  coverColor: string | null;
  notes: string | null;
  days: TripDay[];
  places: TripPlace[];
};

export const tripDetailKey = (id: number) => ["trip", id] as const;

export function useTripDetail(id: number) {
  return useQuery({
    queryKey: tripDetailKey(id),
    queryFn: () => api<TripDetail>(`/api/trips/${id}`),
    staleTime: 30_000,
  });
}

// ─── DayItem 시간/메모 편집 ──────────────────────────────────

export function useUpdateDayItem(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: number;
      startTime?: string | null;
      durationMin?: number | null;
      memo?: string | null;
    }) => {
      const { id, ...patch } = input;
      return api(`/api/day-items/${id}`, {
        method: "PATCH",
        body: patch,
      });
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

// ─── Place CRUD ──────────────────────────────────────────────

export type CreatePlaceInput = {
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  category?: string | null;
  link?: string | null;
  notes?: string | null;
  googlePlaceId?: string | null;
};

export function useCreatePlace(tripId: number) {
  return useMutation({
    mutationFn: (input: CreatePlaceInput) =>
      api<TripPlace>("/api/places", {
        method: "POST",
        body: { ...input, tripId },
      }),
  });
}

export function useUpdatePlace(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number } & Partial<CreatePlaceInput>) => {
      const { id, ...patch } = input;
      return api<TripPlace>(`/api/places/${id}`, {
        method: "PATCH",
        body: patch,
      });
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

export function useDeletePlace(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api(`/api/places/${id}`, { method: "DELETE" }),
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

// ─── Layout (drag·재배치 / Day item append) ─────────────────

export type DayItemLayout = {
  id?: number; // 없으면 신규
  placeId: number;
  startTime: string | null;
  durationMin: number | null;
  memo: string | null;
};

export type TripLayout = {
  days: Array<{ dayId: number; items: DayItemLayout[] }>;
};

// Optimistic update — drop 시 즉시 cache 에 적용, 서버 응답 후 invalidate 로 동기화.
function applyLayout(trip: TripDetail, layout: TripLayout): TripDetail {
  const allItems = new Map<number, TripDayItem>();
  for (const d of trip.days) for (const it of d.items) allItems.set(it.id, it);
  return {
    ...trip,
    days: trip.days.map((d) => {
      const ld = layout.days.find((x) => x.dayId === d.id);
      if (!ld) return d;
      const items: TripDayItem[] = ld.items.map((li, i) => {
        if (li.id != null) {
          const existing = allItems.get(li.id);
          if (existing) {
            return {
              ...existing,
              order: i,
              startTime: li.startTime,
              durationMin: li.durationMin,
              memo: li.memo,
            };
          }
        }
        // 새 item (id 없음) — 임시 음수 id.
        return {
          id: -Math.floor(Math.random() * 1_000_000_000),
          placeId: li.placeId,
          order: i,
          startTime: li.startTime,
          durationMin: li.durationMin,
          memo: li.memo,
        };
      });
      return { ...d, items };
    }),
  };
}

export function useLayoutMutation(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (layout: TripLayout) =>
      api(`/api/trips/${tripId}/layout`, {
        method: "PATCH",
        body: layout,
      }),
    onMutate: async (layout) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), applyLayout(prev, layout));
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      // 실패 시 롤백
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

// 현재 trip 상태로부터 layout 페이로드 생성. 특정 dayId 의 items 끝에
// 새 placeId 를 DayItem 으로 추가하고 싶을 때 helper.
export function buildLayoutWithAppendedPlace(
  trip: TripDetail,
  dayId: number,
  placeId: number,
): TripLayout {
  return {
    days: trip.days.map((d) => {
      const items: DayItemLayout[] = d.items.map((it) => ({
        id: it.id,
        placeId: it.placeId,
        startTime: it.startTime,
        durationMin: it.durationMin,
        memo: it.memo,
      }));
      if (d.id === dayId) {
        items.push({
          placeId,
          startTime: null,
          durationMin: null,
          memo: null,
        });
      }
      return { dayId: d.id, items };
    }),
  };
}

// 통합: itemId 를 toDayId 의 toIdx 위치로 이동 (cross-day 또는 same-day reorder).
// 같은 itemId 유지 → 서버 reconcile 시 row 재사용.
export function buildLayoutWithMovedItem(
  trip: TripDetail,
  itemId: number,
  toDayId: number,
  toIdx: number,
): TripLayout | null {
  // 원본 item 찾기
  let original: TripDay["items"][number] | null = null;
  for (const d of trip.days) {
    const found = d.items.find((it) => it.id === itemId);
    if (found) {
      original = found;
      break;
    }
  }
  if (!original) return null;

  return {
    days: trip.days.map((d) => {
      // 다른 Day 들에선 itemId 제거 (출발 Day 도 포함). 이후 toDayId 면 insert.
      const items: DayItemLayout[] = d.items
        .filter((it) => it.id !== itemId)
        .map((it) => ({
          id: it.id,
          placeId: it.placeId,
          startTime: it.startTime,
          durationMin: it.durationMin,
          memo: it.memo,
        }));
      if (d.id === toDayId) {
        const clamped = Math.max(0, Math.min(toIdx, items.length));
        items.splice(clamped, 0, {
          id: original.id,
          placeId: original.placeId,
          startTime: original.startTime,
          durationMin: original.durationMin,
          memo: original.memo,
        });
      }
      return { dayId: d.id, items };
    }),
  };
}

// Day 내 reorder — fromIdx 의 item 을 toIdx 위치로 이동.
export function buildLayoutWithReorderedDay(
  trip: TripDetail,
  dayId: number,
  fromIdx: number,
  toIdx: number,
): TripLayout {
  return {
    days: trip.days.map((d) => {
      const items: DayItemLayout[] = d.items.map((it) => ({
        id: it.id,
        placeId: it.placeId,
        startTime: it.startTime,
        durationMin: it.durationMin,
        memo: it.memo,
      }));
      if (d.id === dayId && fromIdx !== toIdx) {
        const [moved] = items.splice(fromIdx, 1);
        items.splice(toIdx, 0, moved);
      }
      return { dayId: d.id, items };
    }),
  };
}
