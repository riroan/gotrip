"use client";

// Day 일정(시간·메모·방문 기록), Day 일기, 드래그 배치, 여행 메모.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/lib/toast";
import { useTripMutation, definedOnly } from "./mutation-hooks";
import { mutOpts, tripKey, type TripDetail } from "./core";

type DayItem = TripDetail["days"][number]["items"][number];

export function useUpdateDayItem(tripId: number) {
  return useTripMutation("updateDayItem", tripId, {
    errorTitle: "시간·메모 저장 실패",
    optimistic: (trip, { id, ...patch }) => ({
      ...trip,
      days: trip.days.map((d) => ({
        ...d,
        items: d.items.map((it) => (it.id === id ? ({ ...it, ...definedOnly(patch) } as DayItem) : it)),
      })),
    }),
  });
}

// 일정에서만 빼기 (장소는 남음 → "어느 날에도 없는 장소"). 낙관적 제거.
export function useRemoveDayItem(tripId: number) {
  return useTripMutation("deleteDayItem", tripId, {
    errorTitle: "일정에서 빼기 실패",
    optimistic: (trip, id) => ({
      ...trip,
      days: trip.days.map((d) => ({ ...d, items: d.items.filter((it) => it.id !== id) })),
    }),
  });
}

// Day 일기 (Day.notes) — 호출자가 debounce. 낙관적 update.
export function useUpdateDayNotes(tripId: number) {
  return useTripMutation("updateDayNotes", tripId, {
    errorTitle: "일기 저장 실패",
    optimistic: (trip, { id, notes }) => ({
      ...trip,
      days: trip.days.map((d) => (d.id === id ? { ...d, notes } : d)),
    }),
  });
}

// 하루 이름 — 낙관적, 오프라인 대기열.
export function useUpdateDayTitle(tripId: number) {
  return useTripMutation("updateDayTitle", tripId, {
    errorTitle: "하루 이름 저장 실패",
    optimistic: (trip, { id, title }) => ({
      ...trip,
      days: trip.days.map((d) => (d.id === id ? { ...d, title } : d)),
    }),
  });
}

// 여행 예산 — 낙관적, 오프라인 대기열.
export function useUpdateTripBudget(tripId: number) {
  return useTripMutation("updateTripBudget", tripId, {
    errorTitle: "예산 저장 실패",
    optimistic: (trip, budget) => ({
      ...trip,
      budgetAmount: budget?.amount ?? null,
      budgetCurrency: budget?.currency ?? null,
      budgetPlan: budget?.plan ?? null,
    }),
  });
}

// 지갑 현금 누계 — 낙관적, 오프라인 대기열.
export function useUpdateTripWallet(tripId: number) {
  return useTripMutation("updateTripWallet", tripId, {
    errorTitle: "지갑 저장 실패",
    optimistic: (trip, walletCashIn) => ({ ...trip, walletCashIn }),
  });
}

// 숙소 후보 — 낙관적, 오프라인 대기열.
export function useUpdateStayOptions(tripId: number) {
  return useTripMutation("updateStayOptions", tripId, {
    errorTitle: "숙소 후보 저장 실패",
    optimistic: (trip, stayOptions) => ({ ...trip, stayOptions }),
  });
}

// 여행 시간대 — 헤더의 한 번 탭 고치기.
export function useUpdateTripTimezone(tripId: number) {
  return useTripMutation("updateTripTimezone", tripId, {
    errorTitle: "시간대 저장 실패",
    optimistic: (trip, timezone) => ({ ...trip, timezone }),
  });
}

// 여행 메모 — 낙관적, 오프라인 대기열.
export function useUpdateTripNotes(tripId: number) {
  return useTripMutation("updateTripNotes", tripId, {
    errorTitle: "메모 저장 실패",
    optimistic: (trip, notes) => ({ ...trip, notes }),
  });
}

// 드래그·재배치. 낙관적 반영은 호출자(plan-view)가 이미 함. 실패하면 서버 진실로 되돌리고
// "재시도" 버튼 — 같은 layout 을 다시 보냄.
export function useLayoutMutation(tripId: number) {
  const qc = useQueryClient();
  const { show } = useToast();
  const mut = useMutation({
    ...mutOpts("layout", tripId),
    onMutate: async (layout) => ({ layout }),
    onError: (err, vars, ctx) => {
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
      show({
        variant: "error",
        title: "드래그 저장 실패",
        description: String(err.message ?? err),
        action: { label: "재시도", onClick: () => mut.mutate(ctx?.layout ?? vars) },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripKey(tripId) });
    },
  });
  return mut;
}
