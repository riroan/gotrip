"use client";

// 여행 데이터 mutation 공통 hook.
// - useTripMutation: 낙관적 반영 → 실패 시 되돌리고 토스트 → 끝나면 서버 진실 재조회.
// - useUndoDelete: 즉시 화면에서 숨기고 "되돌리기" 토스트, 토스트가 닫힐 때 실제 삭제 (Gmail·Things 패턴).
//   되돌리기를 누르면 서버는 건드리지 않고 화면만 복원. 토스트가 일시정지돼도 닫힐 때 커밋하므로 어긋나지 않음.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useToast } from "@/lib/toast";
import { mutOpts, tripKey, type MutData, type MutName, type MutVars, type TripDetail } from "./core";

export function useTripMutation<K extends MutName>(
  name: K,
  tripId: number,
  opts: {
    // 캐시에 바로 반영할 모양 (없으면 낙관적 반영 안 함)
    optimistic?: (trip: TripDetail, vars: MutVars<K>) => TripDetail;
    errorTitle: string;
    // false: 끝나도 재조회 안 함 (체크 토글 깜빡임 방지). 앱 재시작 후 재개된 mutation 은
    // registerTripMutationDefaults 의 onSettled 로 재조회됨.
    refetch?: boolean;
  },
) {
  const qc = useQueryClient();
  const { show } = useToast();
  const key = tripKey(tripId);
  return useMutation<MutData<K>, Error, MutVars<K>, { prev: TripDetail | undefined }>({
    ...mutOpts(name, tripId),
    onMutate: async (vars: MutVars<K>) => {
      if (!opts.optimistic) return { prev: undefined };
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<TripDetail>(key);
      if (prev) qc.setQueryData<TripDetail>(key, opts.optimistic(prev, vars));
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      show({ variant: "error", title: opts.errorTitle, description: String(err.message ?? err) });
    },
    onSettled: () => (opts.refetch === false ? undefined : qc.invalidateQueries({ queryKey: key })),
  });
}

export function useUndoDelete<T extends { id: number }>(
  tripId: number,
  opts: {
    find: (trip: TripDetail, id: number) => T | undefined;
    remove: (trip: TripDetail, id: number) => TripDetail;
    // 그 사이 다른 변경이 있었을 수 있으니 현재 캐시(cur)에 지운 것만 되살림
    restore: (cur: TripDetail, removed: T, prev: TripDetail) => TripDetail;
    commit: (id: number) => void;
    title: (label: string) => string;
    refetchOnUndo?: boolean;
  },
) {
  const qc = useQueryClient();
  const { show } = useToast();
  const { find, remove, restore, commit, title, refetchOnUndo } = opts;
  return useCallback(
    (id: number, label: string) => {
      const key = tripKey(tripId);
      void qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<TripDetail>(key);
      const removed = prev ? find(prev, id) : undefined;
      if (!prev || !removed) return;
      qc.setQueryData<TripDetail>(key, remove(prev, id));
      let undone = false;
      show({
        variant: "info",
        title: title(label),
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            undone = true;
            const cur = qc.getQueryData<TripDetail>(key);
            if (cur) qc.setQueryData<TripDetail>(key, restore(cur, removed, prev));
            if (refetchOnUndo) void qc.invalidateQueries({ queryKey: key });
          },
        },
        onClose: () => {
          if (!undone) commit(id);
        },
      });
    },
    [qc, tripId, show, find, remove, restore, commit, title, refetchOnUndo],
  );
}

// patch 에서 undefined 는 "안 바꿈" — 객체에 덮어쓸 값만
export function definedOnly<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}
