"use client";

// 여행 데이터 mutation 공통 hook.
// - useTripMutation: 낙관적 반영 → 실패 시 되돌리고 토스트 → 끝나면 서버 진실 재조회.
// - useUndoDelete: 즉시 화면에서 숨기고 "되돌리기" 토스트, 토스트가 닫힐 때 실제 삭제 (Gmail·Things 패턴).
//   되돌리기를 누르면 서버는 건드리지 않고 화면만 복원. 토스트가 일시정지돼도 닫힐 때 커밋하므로 어긋나지 않음.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useToast } from "@/lib/toast";
import { mutOpts, refetchTripAfter, tripKey, withOnceKey, type MutData, type MutName, type MutVars, type TripDetail } from "./core";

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
  const m = useMutation<MutData<K>, Error, MutVars<K>, { prev: TripDetail | undefined }>({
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
    onSettled: () => refetchTripAfter(qc, tripId, opts.refetch !== false),
  });
  // 오프라인에서 막 만든(음수 임시 id) 항목을 고치거나 지우거나 옮기면 서버에 보낼 대상이 없음 —
  // 예전엔 연결된 뒤 '실패' 토스트로 되돌아가거나 조용히 버려졌음. 저장될 때까지 막고 알림.
  const guard = (vars: MutVars<K>) => {
    if (!targetsUnsaved(name, vars)) return false;
    show({ variant: "info", title: "아직 저장 전인 항목이야", description: "인터넷이 연결돼 저장되면 고칠 수 있어" });
    return true;
  };
  return {
    ...m,
    mutate: ((vars: MutVars<K>, o?: Parameters<typeof m.mutate>[1]) => {
      if (guard(vars)) return;
      m.mutate(withOnceKey(name, vars), o);
    }) as typeof m.mutate,
    mutateAsync: ((vars: MutVars<K>, o?: Parameters<typeof m.mutateAsync>[1]) =>
      guard(vars) ? Promise.reject(new Error("unsaved")) : m.mutateAsync(withOnceKey(name, vars), o)) as typeof m.mutateAsync,
  };
}

const ID_TARGETED = new Set<string>([
  "updatePlace", "deletePlace", "updateDayItem", "deleteDayItem", "updateChecklist", "deleteChecklist",
  "updateBooking", "deleteBooking", "updateExpense", "deleteExpense",
]);
export function targetsUnsaved(name: string, vars: unknown): boolean {
  if (vars == null) return false;
  if (ID_TARGETED.has(name)) {
    if (typeof vars === "number") return vars < 0;
    if (typeof vars === "object" && "id" in vars && typeof (vars as { id: unknown }).id === "number") return (vars as { id: number }).id < 0;
    return false;
  }
  // 일정 배치(드래그·옮기기·동선 정리): 임시 장소가 끼어 있으면 서버가 거절
  if (name === "layout") return /"placeId":-\d/.test(JSON.stringify(vars));
  return false;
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
      let committed = false;
      const commitOnce = () => {
        if (undone || committed) return;
        committed = true;
        document.removeEventListener("visibilitychange", onHide);
        commit(id);
      };
      // 되돌리기 토스트(5초)가 닫히기 전에 앱을 내리거나 닫으면 삭제가 서버로 안 가서
      // 다음에 열면 지운 게 되살아났음 → 화면이 숨겨지는 순간 바로 보냄
      function onHide() {
        if (document.visibilityState === "hidden") commitOnce();
      }
      document.addEventListener("visibilitychange", onHide);
      show({
        variant: "info",
        title: title(label),
        duration: 5000,
        action: {
          label: "되돌리기",
          onClick: () => {
            // 이미 서버로 보냈으면(앱을 잠깐 내렸다 옴) 되살릴 수 없음 — 화면을 서버 상태와 맞춤
            if (committed) {
              void qc.invalidateQueries({ queryKey: key });
              return;
            }
            undone = true;
            document.removeEventListener("visibilitychange", onHide);
            const cur = qc.getQueryData<TripDetail>(key);
            if (cur) qc.setQueryData<TripDetail>(key, restore(cur, removed, prev));
            if (refetchOnUndo) void qc.invalidateQueries({ queryKey: key });
          },
        },
        onClose: commitOnce,
      });
    },
    [qc, tripId, show, find, remove, restore, commit, title, refetchOnUndo],
  );
}

// patch 에서 undefined 는 "안 바꿈" — 객체에 덮어쓸 값만
export function definedOnly<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}
