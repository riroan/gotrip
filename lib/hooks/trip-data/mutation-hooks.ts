"use client";

// 여행 데이터 mutation 공통 hook.
// - useTripMutation: 낙관적 반영 → 실패 시 되돌리고 토스트 → 끝나면 서버 진실 재조회.
// - useUndoDelete: 즉시 화면에서 숨기고 "되돌리기" 토스트, 토스트가 닫힐 때 실제 삭제 (Gmail·Things 패턴).
//   되돌리기를 누르면 서버는 건드리지 않고 화면만 복원. 토스트가 일시정지돼도 닫힐 때 커밋하므로 어긋나지 않음.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useToast } from "@/lib/toast";
import { hideUntilSent, mutOpts, pendingFor, refetchTripAfter, savedItemId, tripKey, withOnceKey, withSavedId, type MutData, type MutName, type MutVars, type TripDetail } from "./core";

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
      // 뒤에 밀린 저장이 있으면 통째로 되돌리지 않음 — 그것들까지 화면에서 사라지고, 그 옛 화면에서 이어 고치면
      // 서버에 올라간 뒤의 저장을 덮어씀. 다 보낸 뒤 서버 값으로 맞춰짐 (자기 자신은 아직 pending 이라 1)
      if (ctx?.prev && pendingFor(qc, tripId) <= 1) qc.setQueryData(key, ctx.prev);
      show({ variant: "error", title: opts.errorTitle, description: String(err.message ?? err) });
    },
    onSettled: (_d, err) => refetchTripAfter(qc, tripId, opts.refetch !== false || !!err),
  });
  // 오프라인에서 막 만든(음수 임시 id) 항목도 고치고 지울 수 있음 — 보낼 때 앞 요청이 만든 진짜 id 로 바꿔 보냄 (core.serverId)
  return {
    ...m,
    mutate: ((vars: MutVars<K>, o?: Parameters<typeof m.mutate>[1]) => m.mutate(withOnceKey(name, withSavedId(name, vars)), o)) as typeof m.mutate,
    mutateAsync: ((vars: MutVars<K>, o?: Parameters<typeof m.mutateAsync>[1]) =>
      m.mutateAsync(withOnceKey(name, withSavedId(name, vars)), o)) as typeof m.mutateAsync,
  };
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
      const unhide = hideUntilSent(tripId, (t) => remove(t, savedItemId(id) ?? id));
      let undone = false;
      let committed = false;
      const commitOnce = () => {
        if (undone || committed) return;
        committed = true;
        document.removeEventListener("visibilitychange", onHide);
        commit(id);
        unhide(); // 이제 보내는 중이라 다시 받아도 화면 값을 씀 (fetchTrip)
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
            unhide();
            document.removeEventListener("visibilitychange", onHide);
            const cur = qc.getQueryData<TripDetail>(key);
            if (cur) qc.setQueryData<TripDetail>(key, restore(remove(cur, id), removed, prev));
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
