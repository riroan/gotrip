"use client";

// Trip 상세 데이터 형태. 서버가 getTripById 로 준 것을 그대로 캐시.
// dnd-kit 작업 중에는 TanStack Query 캐시가 진실 원천.
import {
  useQuery,
  useMutation,
  useQueryClient,
  onlineManager,
  type QueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import type { TripLayout } from "@/lib/schemas/layout";
import type { PlaceCreateInput, PlaceUpdateInput } from "@/lib/schemas/place";
import type { ExpenseCreateInput, ExpenseUpdateInput } from "@/lib/schemas/expense";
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
      // 여행 기록 v2 — null 이면 미방문 / 미평가
      visitedAt: string | null;
      rating: number | null;
    }>;
  }>;
  places: Array<{
    id: number;
    name: string;
    alias: string | null;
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
    // true = 벽시계 시각 (lib/booking-time.ts 참고)
    localTime: boolean;
    location: string | null;
    code: string | null;
    notes: string | null;
  }>;
  // 여행 경비 — 통화별 합산만 (환산 없음)
  expenses: Array<{
    id: number;
    amount: number;
    currency: string;
    category: string | null;
    memo: string | null;
    spentOn: string; // ISO, UTC 자정 (여행지 날짜)
  }>;
};

export const tripKey = (id: number) => ["trip", id] as const;

// ---- 내부 헬퍼 ----

// 표준 JSON API 호출. 에러 응답에서 `.error` 필드를 메시지로 추출,
// 빈 응답(예: 일부 DELETE) 은 undefined 반환.
async function apiJson<T>(
  url: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const { method = "GET", body } = options;
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(err?.error ?? `${method} ${url} failed`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// 낙관적 추가용 임시 식별자. 음수 단조감소 — 양수 서버 id 와 절대 충돌하지 않음.
// 서버 응답 도착 후 invalidate 로 실제 id 로 교체된다.
let _nextOptimisticId = -1;
function makeOptimisticId(): number {
  return _nextOptimisticId--;
}

// ---- 오프라인 내구성 mutation 레지스트리 ----
//
// 여행 중 신호가 없을 때 "다녀왔어 ✓" / 체크리스트 토글 등이 사라지지 않게:
// - networkMode 'online'(기본) 이라 오프라인이면 mutation 은 실패 대신 pause.
// - pause 된 mutation 은 query-client 의 persister 가 IndexedDB 에 함께 저장.
// - 앱이 iOS 에 의해 종료됐다가 다시 열려도, 복원 후 mutationKey 로 아래 함수를
//   찾아 재전송 (closure 는 직렬화 안 되므로 변수만으로 요청을 재구성할 수 있어야 함).
// - 같은 trip 의 mutation 은 scope 로 직렬 실행 → 순서 보존.
const MUT = "trip-mut" as const;

export const tripMutationFns = {
  createPlace: (tripId: number, input: Omit<PlaceCreateInput, "tripId">) =>
    apiJson<TripDetail["places"][number]>(`/api/places`, {
      method: "POST",
      body: { ...input, tripId },
    }),
  updatePlace: (_tripId: number, { id, ...input }: { id: number } & PlaceUpdateInput) =>
    apiJson<TripDetail["places"][number]>(`/api/places/${id}`, {
      method: "PATCH",
      body: input,
    }),
  deletePlace: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/places/${id}`, { method: "DELETE" });
    return id;
  },
  updateDayItem: (
    _tripId: number,
    {
      id,
      ...patch
    }: {
      id: number;
      startTime?: string | null;
      durationMin?: number | null;
      memo?: string | null;
      visitedAt?: string | null;
      rating?: number | null;
    },
  ) =>
    apiJson<unknown>(`/api/day-items/${id}`, { method: "PATCH", body: patch }),
  deleteDayItem: async (_tripId: number, id: number) => {
    await apiJson<unknown>(`/api/day-items/${id}`, { method: "DELETE" });
    return id;
  },
  updateDayNotes: (
    _tripId: number,
    { id, notes }: { id: number; notes: string | null },
  ) => apiJson<unknown>(`/api/days/${id}`, { method: "PATCH", body: { notes } }),
  layout: async (tripId: number, layout: TripLayout) => {
    await apiJson<unknown>(`/api/trips/${tripId}/layout`, {
      method: "PATCH",
      body: layout,
    });
    return layout;
  },
  createChecklist: (tripId: number, input: ChecklistInput) =>
    apiJson<TripDetail["checklists"][number]>(`/api/checklist`, {
      method: "POST",
      body: { ...input, tripId },
    }),
  updateChecklist: (
    _tripId: number,
    {
      id,
      ...patch
    }: { id: number; text?: string; category?: string | null; done?: boolean },
  ) =>
    apiJson<TripDetail["checklists"][number]>(`/api/checklist/${id}`, {
      method: "PATCH",
      body: patch,
    }),
  deleteChecklist: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/checklist/${id}`, { method: "DELETE" });
    return id;
  },
  createBooking: (tripId: number, input: BookingInput) =>
    apiJson<TripDetail["bookings"][number]>(`/api/booking`, {
      method: "POST",
      body: { ...input, tripId },
    }),
  updateBooking: (
    _tripId: number,
    { id, ...patch }: { id: number } & Partial<BookingInput>,
  ) =>
    apiJson<TripDetail["bookings"][number]>(`/api/booking/${id}`, {
      method: "PATCH",
      body: patch,
    }),
  updateTripNotes: (tripId: number, notes: string | null) =>
    apiJson<unknown>(`/api/trips/${tripId}`, { method: "PATCH", body: { notes } }),
  createExpense: (tripId: number, input: Omit<ExpenseCreateInput, "tripId">) =>
    apiJson<TripDetail["expenses"][number]>(`/api/expenses`, {
      method: "POST",
      body: { ...input, tripId },
    }),
  updateExpense: (_tripId: number, { id, ...patch }: { id: number } & ExpenseUpdateInput) =>
    apiJson<unknown>(`/api/expenses/${id}`, { method: "PATCH", body: patch }),
  deleteExpense: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/expenses/${id}`, { method: "DELETE" });
    return id;
  },
  deleteBooking: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/booking/${id}`, { method: "DELETE" });
    return id;
  },
};

type MutFns = typeof tripMutationFns;
type MutName = keyof MutFns;

// 각 hook 공통: key(재개용 식별) + fn + scope(직렬화).
function mutOpts<K extends MutName>(name: K, tripId: number) {
  const fn = tripMutationFns[name] as (
    tripId: number,
    vars: Parameters<MutFns[K]>[1],
  ) => ReturnType<MutFns[K]>;
  return {
    mutationKey: [MUT, name, tripId] as const,
    mutationFn: (vars: Parameters<MutFns[K]>[1]) => fn(tripId, vars),
    scope: { id: `trip-${tripId}` },
  };
}

// QueryClient 생성 직후 1회. 앱 재시작 후 복원된 paused mutation 은 hook 의 closure 가
// 없으므로 이 defaults 의 mutationFn / onSettled 로 실행된다.
export function registerTripMutationDefaults(client: QueryClient) {
  for (const name of Object.keys(tripMutationFns) as MutName[]) {
    client.setMutationDefaults([MUT, name], {
      mutationFn: (vars: unknown, ctx) => {
        const tripId = Number(ctx.mutationKey?.[2]);
        return (
          tripMutationFns[name] as (t: number, v: unknown) => Promise<unknown>
        )(tripId, vars);
      },
      onSettled: (_d, _e, _v, _r, ctx) => {
        const tripId = Number(ctx.mutationKey?.[2]);
        if (Number.isFinite(tripId)) {
          client.invalidateQueries({ queryKey: tripKey(tripId) });
        }
      },
    });
  }
}

// 다이얼로그 저장 헬퍼. 오프라인이면 mutation 이 pause 되어 promise 가 온라인 복귀까지
// resolve 되지 않음 → await 하면 시트가 "저장 중" 으로 멈춤. 낙관적 업데이트는 이미
// 반영됐으니 오프라인이면 기다리지 않고 바로 반환(= 시트 닫기).
export async function settleUnlessOffline<T>(p: Promise<T>): Promise<void> {
  if (!onlineManager.isOnline()) {
    p.catch(() => undefined);
    return;
  }
  await p;
}

// 버튼 disable 용 — paused(오프라인 대기) 는 "진행 중" 으로 보지 않음.
export function isBusy(m: { isPending: boolean; isPaused: boolean }) {
  return m.isPending && !m.isPaused;
}

// ---- Query ----

export function useTripData(tripId: number, initial: TripDetail) {
  return useQuery({
    queryKey: tripKey(tripId),
    queryFn: () => apiJson<TripDetail>(`/api/trips/${tripId}`),
    initialData: initial,
    staleTime: 1000 * 30,
  });
}

// ---- Place mutations ----

export function useCreatePlace(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("createPlace", tripId),
    onError: (err) => {
      show({
        variant: "error",
        title: "장소 추가 실패",
        description: String(err.message ?? err),
      });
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
    ...mutOpts("updatePlace", tripId),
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
      show({
        variant: "error",
        title: "장소 수정 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// 장소 삭제 + "되돌리기" 토스트 (Gmail·Things 패턴). 확인 다이얼로그 대신:
// 즉시 화면에서 숨기고, 토스트가 닫힐 때 실제 DELETE. 되돌리기를 누르면 서버는 건드리지
// 않고 화면만 복원. 토스트가 터치·호버로 일시정지돼도 닫힐 때 커밋하므로 어긋나지 않음.
export function useDeletePlaceWithUndo(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  const del = useDeletePlace(tripId);
  const mutate = del.mutate;
  return useCallback(
    (placeId: number, label: string) => {
      void qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      const removed = prev?.places.find((p) => p.id === placeId);
      if (prev) qc.setQueryData<TripDetail>(tripKey(tripId), withoutPlace(prev, placeId));
      let undone = false;
      show({
        variant: "info",
        title: `"${label}" 삭제됨`,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            // 그 사이 다른 변경이 있었을 수 있으니 스냅샷 대신 장소·배치만 되살리고 서버 재확인.
            const cur = qc.getQueryData<TripDetail>(tripKey(tripId));
            if (cur && prev && removed) {
              qc.setQueryData<TripDetail>(tripKey(tripId), {
                ...cur,
                places: [...cur.places, removed],
                days: cur.days.map((d) => {
                  const before = prev.days.find((pd) => pd.id === d.id);
                  return before ? { ...d, items: before.items } : d;
                }),
              });
            }
            void qc.invalidateQueries({ queryKey: tripKey(tripId) });
          },
        },
        onClose: () => {
          if (!undone) mutate(placeId);
        },
      });
    },
    [qc, tripId, show, mutate],
  );
}

function withoutPlace(trip: TripDetail, placeId: number): TripDetail {
  return {
    ...trip,
    places: trip.places.filter((p) => p.id !== placeId),
    days: trip.days.map((d) => ({
      ...d,
      items: d.items.filter((it) => it.placeId !== placeId),
    })),
  };
}

export function useDeletePlace(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("deletePlace", tripId),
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
      show({
        variant: "error",
        title: "삭제 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// ---- DayItem 시간·메모 편집 ----

export function useUpdateDayItem(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("updateDayItem", tripId),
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
      show({
        variant: "error",
        title: "시간·메모 저장 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// 일정에서만 빼기 (장소는 남음 → "어느 날에도 없는 장소"). 낙관적 제거.
export function useRemoveDayItem(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("deleteDayItem", tripId),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          days: prev.days.map((d) => ({ ...d, items: d.items.filter((it) => it.id !== id) })),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "일정에서 빼기 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// Day 일기 (Day.notes) 편집 — 여행 기록 v2 Stage 2.
// debounce 500ms 후 호출되는 패턴 (호출자가 직접 debounce). 낙관적 update.
export function useUpdateDayNotes(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("updateDayNotes", tripId),
    onMutate: async ({ id, notes }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          days: prev.days.map((d) => (d.id === id ? { ...d, notes } : d)),
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({
        variant: "error",
        title: "일기 저장 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// ---- Layout mutation (드래그·재배치) ----

export function useLayoutMutation(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  const mut = useMutation({
    ...mutOpts("layout", tripId),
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

export function useCreateChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("createChecklist", tripId),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        const nextOrder =
          prev.checklists.reduce((m, c) => Math.max(m, c.order), -1) + 1;
        const tmp: TripDetail["checklists"][number] = {
          id: makeOptimisticId(),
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
      show({
        variant: "error",
        title: "체크리스트 추가 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// 지난 여행 체크리스트 가져오기 (온라인 전용 — 오프라인 대기열 대상 아님).
export function useImportChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    mutationFn: () =>
      apiJson<{ imported: number; from: string }>(`/api/checklist/import`, {
        method: "POST",
        body: { tripId },
      }),
    networkMode: "always",
    onSuccess: ({ imported, from }) => {
      show(
        imported > 0
          ? { variant: "success", title: `${imported}개 가져옴`, description: `"${from}" 체크리스트에서` }
          : { variant: "info", title: "새로 가져올 항목이 없어", description: `"${from}" 항목이 이미 다 있어` },
      );
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
    },
    onError: (err) => {
      const msg = String(err.message ?? err);
      show({
        variant: "error",
        title: "가져오기 실패",
        description: msg.includes("no_source")
          ? "체크리스트가 있는 다른 여행이 없어"
          : msg.includes("failed") || err instanceof TypeError
            ? "연결 상태를 확인해줘"
            : msg,
      });
    },
  });
}

export function useUpdateChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("updateChecklist", tripId),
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
      show({
        variant: "error",
        title: "체크리스트 저장 실패",
        description: String(err.message ?? err),
      });
    },
    // toggle 깜빡임 방지 — 서버 진실 재확인 안 함.
    // (no-op 으로 명시해 defaults 의 invalidate onSettled 를 덮어씀. 앱 재시작 후 재개된
    //  mutation 만 defaults 를 타서 invalidate.)
    onSettled: () => undefined,
  });
}

// 체크리스트 항목 삭제 + "되돌리기" 토스트 (장소 삭제와 같은 패턴 — 토스트가 닫힐 때 서버 삭제).
export function useDeleteChecklistWithUndo(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  const mutate = useDeleteChecklist(tripId).mutate;
  return useCallback(
    (id: number, text: string) => {
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      const removed = prev?.checklists.find((c) => c.id === id);
      if (!prev || !removed) return;
      qc.setQueryData<TripDetail>(tripKey(tripId), {
        ...prev,
        checklists: prev.checklists.filter((c) => c.id !== id),
      });
      let undone = false;
      show({
        variant: "info",
        title: `"${text}" 삭제됨`,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            const cur = qc.getQueryData<TripDetail>(tripKey(tripId));
            if (cur) {
              qc.setQueryData<TripDetail>(tripKey(tripId), {
                ...cur,
                checklists: [...cur.checklists, removed].sort((a, b) => a.order - b.order),
              });
            }
          },
        },
        onClose: () => {
          if (!undone) mutate(id);
        },
      });
    },
    [qc, tripId, show, mutate],
  );
}

export function useDeleteChecklist(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("deleteChecklist", tripId),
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
      show({
        variant: "error",
        title: "삭제 실패",
        description: String(err.message ?? err),
      });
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

export function useCreateBooking(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("createBooking", tripId),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        const tmp: TripDetail["bookings"][number] = {
          id: makeOptimisticId(),
          kind: input.kind,
          title: input.title,
          startAt: input.startAt,
          endAt: input.endAt ?? null,
          localTime: true,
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
      show({
        variant: "error",
        title: "예약 추가 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

export function useUpdateBooking(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("updateBooking", tripId),
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        const next = prev.bookings
          .map((b) =>
            b.id === id
              ? { ...b, ...patch, ...(patch.startAt ? { localTime: true } : {}) }
              : b,
          )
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
      show({
        variant: "error",
        title: "예약 저장 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// 예약 삭제 + "되돌리기" 토스트 (장소·체크리스트와 같은 패턴).
export function useDeleteBookingWithUndo(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  const mutate = useDeleteBooking(tripId).mutate;
  return useCallback(
    (id: number, title: string) => {
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      const removed = prev?.bookings.find((b) => b.id === id);
      if (!prev || !removed) return;
      qc.setQueryData<TripDetail>(tripKey(tripId), {
        ...prev,
        bookings: prev.bookings.filter((b) => b.id !== id),
      });
      let undone = false;
      show({
        variant: "info",
        title: `"${title}" 삭제됨`,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            const cur = qc.getQueryData<TripDetail>(tripKey(tripId));
            if (cur) {
              qc.setQueryData<TripDetail>(tripKey(tripId), {
                ...cur,
                bookings: [...cur.bookings, removed].sort((a, b) => a.startAt.localeCompare(b.startAt)),
              });
            }
          },
        },
        onClose: () => {
          if (!undone) mutate(id);
        },
      });
    },
    [qc, tripId, show, mutate],
  );
}

export function useDeleteBooking(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("deleteBooking", tripId),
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
      show({
        variant: "error",
        title: "삭제 실패",
        description: String(err.message ?? err),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// ---- Expense mutations ----

// 경비 추가 — 낙관적 (오프라인이면 대기열, 재시작 후 재전송).
export function useCreateExpense(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("createExpense", tripId),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          expenses: [
            ...prev.expenses,
            {
              id: makeOptimisticId(),
              amount: input.amount,
              currency: input.currency,
              category: input.category ?? null,
              memo: input.memo ?? null,
              spentOn: `${input.spentOn}T00:00:00.000Z`,
            },
          ],
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "경비 저장 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

// 경비 삭제 + 되돌리기 (다른 삭제와 같은 패턴). 아직 서버에 없는(음수 id) 항목은 화면에서만 제거.
export function useDeleteExpenseWithUndo(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  const mutate = useMutation({
    ...mutOpts("deleteExpense", tripId),
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  }).mutate;
  return useCallback(
    (id: number, label: string) => {
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      const removed = prev?.expenses.find((e) => e.id === id);
      if (!prev || !removed) return;
      qc.setQueryData<TripDetail>(tripKey(tripId), {
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
      });
      let undone = false;
      show({
        variant: "info",
        title: `${label} 삭제됨`,
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            const cur = qc.getQueryData<TripDetail>(tripKey(tripId));
            if (cur) qc.setQueryData<TripDetail>(tripKey(tripId), { ...cur, expenses: [...cur.expenses, removed] });
          },
        },
        onClose: () => {
          if (!undone && id > 0) mutate(id);
        },
      });
    },
    [qc, tripId, show, mutate],
  );
}

// 여행 메모 저장 — 낙관적, 오프라인 대기열.
export function useUpdateTripNotes(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("updateTripNotes", tripId),
    onMutate: async (notes) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) qc.setQueryData<TripDetail>(tripKey(tripId), { ...prev, notes });
      return { prev };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "메모 저장 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}

export function useUpdateExpense(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  return useMutation({
    ...mutOpts("updateExpense", tripId),
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: tripKey(tripId) });
      const prev = qc.getQueryData<TripDetail>(tripKey(tripId));
      if (prev) {
        qc.setQueryData<TripDetail>(tripKey(tripId), {
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.id === id
              ? {
                  ...e,
                  ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
                  ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
                  ...(patch.category !== undefined ? { category: patch.category ?? null } : {}),
                  ...(patch.memo !== undefined ? { memo: patch.memo ?? null } : {}),
                  ...(patch.spentOn !== undefined ? { spentOn: `${patch.spentOn}T00:00:00.000Z` } : {}),
                }
              : e,
          ),
        });
      }
      return { prev };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(tripKey(tripId), ctx.prev);
      show({ variant: "error", title: "경비 수정 실패", description: String(err.message ?? err) });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: tripKey(tripId) }),
  });
}
