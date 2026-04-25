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

export type ChecklistItem = {
  id: number;
  text: string;
  category: string | null;
  done: boolean;
  order: number;
};

export type BookingKind = "flight" | "stay" | "transport";

export type Booking = {
  id: number;
  kind: BookingKind | string; // 서버 검증, 런타임은 위 3개만 옴
  title: string;
  startAt: string; // ISO
  endAt: string | null;
  location: string | null;
  code: string | null;
  notes: string | null;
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
  checklists: ChecklistItem[];
  bookings: Booking[];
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
      // 실패 시 롤백 + 서버 진실 재확인
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) });
    },
  });
}

// DayItem → DayItemLayout (서버 페이로드 형태) 변환.
function toLayoutItem(it: TripDayItem): DayItemLayout {
  return {
    id: it.id,
    placeId: it.placeId,
    startTime: it.startTime,
    durationMin: it.durationMin,
    memo: it.memo,
  };
}

// trip → 모든 day 의 items 를 layout 형태로 펼친 base. 호출자가 특정 day 만 수정.
function baseLayout(trip: TripDetail): TripLayout {
  return {
    days: trip.days.map((d) => ({
      dayId: d.id,
      items: d.items.map(toLayoutItem),
    })),
  };
}

// 특정 day 의 items 를 변환 함수로 갈아끼움.
function withDayItems(
  layout: TripLayout,
  dayId: number,
  fn: (items: DayItemLayout[]) => DayItemLayout[],
): TripLayout {
  return {
    days: layout.days.map((d) =>
      d.dayId === dayId ? { ...d, items: fn(d.items) } : d,
    ),
  };
}

// 현재 trip 상태로부터 layout 페이로드 생성. 특정 dayId 의 items 끝에
// 새 placeId 를 DayItem 으로 추가하고 싶을 때 helper.
export function buildLayoutWithAppendedPlace(
  trip: TripDetail,
  dayId: number,
  placeId: number,
): TripLayout {
  return withDayItems(baseLayout(trip), dayId, (items) => [
    ...items,
    { placeId, startTime: null, durationMin: null, memo: null },
  ]);
}

// 통합: itemId 를 toDayId 의 toIdx 위치로 이동 (cross-day 또는 same-day reorder).
// 같은 itemId 유지 → 서버 reconcile 시 row 재사용.
export function buildLayoutWithMovedItem(
  trip: TripDetail,
  itemId: number,
  toDayId: number,
  toIdx: number,
): TripLayout | null {
  let original: TripDayItem | null = null;
  for (const d of trip.days) {
    const found = d.items.find((it) => it.id === itemId);
    if (found) {
      original = found;
      break;
    }
  }
  if (!original) return null;

  // 모든 day 에서 itemId 제거 → toDayId 에 insert.
  const stripped: TripLayout = {
    days: trip.days.map((d) => ({
      dayId: d.id,
      items: d.items.filter((it) => it.id !== itemId).map(toLayoutItem),
    })),
  };
  return withDayItems(stripped, toDayId, (items) => {
    const clamped = Math.max(0, Math.min(toIdx, items.length));
    const next = [...items];
    next.splice(clamped, 0, toLayoutItem(original!));
    return next;
  });
}

// Day 내 reorder — fromIdx 의 item 을 toIdx 위치로 이동.
export function buildLayoutWithReorderedDay(
  trip: TripDetail,
  dayId: number,
  fromIdx: number,
  toIdx: number,
): TripLayout {
  if (fromIdx === toIdx) return baseLayout(trip);
  return withDayItems(baseLayout(trip), dayId, (items) => {
    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    return next;
  });
}

// ─── ChecklistItem CRUD (낙관적 업데이트) ──────────────────────

export type CreateChecklistInput = {
  text: string;
  category?: string | null;
};

// 낙관적 업데이트용 임시 음수 id (서버 응답 후 invalidate 로 교체).
let _tmpChecklistId = -1;

export function useCreateChecklist(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateChecklistInput) =>
      api<ChecklistItem>("/api/checklist", {
        method: "POST",
        body: { ...input, tripId },
      }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        const nextOrder =
          prev.checklists.reduce((m, c) => Math.max(m, c.order), -1) + 1;
        const tmp: ChecklistItem = {
          id: _tmpChecklistId--,
          text: input.text,
          category: input.category ?? null,
          done: false,
          order: nextOrder,
        };
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), {
          ...prev,
          checklists: [...prev.checklists, tmp],
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

export function useUpdateChecklist(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: number;
      text?: string;
      category?: string | null;
      done?: boolean;
    }) => {
      const { id, ...patch } = input;
      return api<ChecklistItem>(`/api/checklist/${id}`, {
        method: "PATCH",
        body: patch,
      });
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), {
          ...prev,
          checklists: prev.checklists.map((c) =>
            c.id === id ? { ...c, ...patch } : c,
          ),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    // toggle 깜빡임 방지 — 서버 진실 재확인 안 함 (드래그 fix 197757b 패턴)
  });
}

export function useDeleteChecklist(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api(`/api/checklist/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), {
          ...prev,
          checklists: prev.checklists.filter((c) => c.id !== id),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

// ─── Booking CRUD ──────────────────────────────────────────────

export type CreateBookingInput = {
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
  return useMutation({
    mutationFn: (input: CreateBookingInput) =>
      api<Booking>("/api/booking", {
        method: "POST",
        body: { ...input, tripId },
      }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        const tmp: Booking = {
          id: _tmpBookingId--,
          kind: input.kind,
          title: input.title,
          startAt: input.startAt,
          endAt: input.endAt ?? null,
          location: input.location ?? null,
          code: input.code ?? null,
          notes: input.notes ?? null,
        };
        const merged = [...(prev.bookings ?? []), tmp].sort((a, b) =>
          a.startAt.localeCompare(b.startAt),
        );
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), {
          ...prev,
          bookings: merged,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

export function useUpdateBooking(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number } & Partial<CreateBookingInput>) => {
      const { id, ...patch } = input;
      return api<Booking>(`/api/booking/${id}`, {
        method: "PATCH",
        body: patch,
      });
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        const next = (prev.bookings ?? [])
          .map((b) => (b.id === id ? { ...b, ...patch } : b))
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), {
          ...prev,
          bookings: next,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}

export function useDeleteBooking(tripId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api(`/api/booking/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: tripDetailKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripDetailKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripDetailKey(tripId), {
          ...prev,
          bookings: (prev.bookings ?? []).filter((b) => b.id !== id),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripDetailKey(tripId), ctx.prev);
    },
    onSettled: () =>
      qc.invalidateQueries({ queryKey: tripDetailKey(tripId) }),
  });
}
