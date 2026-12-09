"use client";

import { useCallback } from "react";
import { useTripMutation, useUndoDelete } from "./mutation-hooks";
import { makeOptimisticId, type TripDetail } from "./core";

type Expense = TripDetail["expenses"][number];

// 경비 추가 — 낙관적 (오프라인이면 대기열, 재시작 후 재전송).
export function useCreateExpense(tripId: number) {
  return useTripMutation("createExpense", tripId, {
    errorTitle: "경비 저장 실패",
    optimistic: (trip, input) => ({
      ...trip,
      expenses: [
        ...trip.expenses,
        {
          id: makeOptimisticId(),
          amount: input.amount,
          currency: input.currency,
          category: input.category ?? null,
          memo: input.memo ?? null,
          cash: input.cash ?? false,
          spentOn: `${input.spentOn}T00:00:00.000Z`,
        },
      ],
    }),
  });
}

export function useUpdateExpense(tripId: number) {
  return useTripMutation("updateExpense", tripId, {
    errorTitle: "경비 수정 실패",
    optimistic: (trip, { id, ...patch }) => ({
      ...trip,
      expenses: trip.expenses.map((e) =>
        e.id === id
          ? {
              ...e,
              ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
              ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
              ...(patch.category !== undefined ? { category: patch.category ?? null } : {}),
              ...(patch.memo !== undefined ? { memo: patch.memo ?? null } : {}),
              ...(patch.cash !== undefined ? { cash: patch.cash } : {}),
              ...(patch.spentOn !== undefined ? { spentOn: `${patch.spentOn}T00:00:00.000Z` } : {}),
            }
          : e,
      ),
    }),
  });
}

const expenseUndo = {
  find: (trip: TripDetail, id: number) => trip.expenses.find((e) => e.id === id),
  remove: (trip: TripDetail, id: number): TripDetail => ({
    ...trip,
    expenses: trip.expenses.filter((e) => e.id !== id),
  }),
  restore: (cur: TripDetail, removed: Expense): TripDetail => ({ ...cur, expenses: [...cur.expenses, removed] }),
  title: (label: string) => `${label} 삭제됨`,
};

// 경비 삭제 + 되돌리기. 아직 서버에 없는(음수 id) 항목은 화면에서만 제거.
export function useDeleteExpenseWithUndo(tripId: number) {
  // 화면은 useUndoDelete 가 이미 지웠으므로 낙관적 반영 없이 서버 호출만
  const mutate = useTripMutation("deleteExpense", tripId, { errorTitle: "삭제 실패" }).mutate;
  const commit = useCallback((id: number) => {
    if (id > 0) mutate(id);
  }, [mutate]);
  return useUndoDelete(tripId, { ...expenseUndo, commit });
}
