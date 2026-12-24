"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/lib/toast";
import { useTripMutation, useUndoDelete } from "./mutation-hooks";
import { apiJson, makeOptimisticId, tripKey, type TripDetail } from "./core";

type Item = TripDetail["checklists"][number];

const withoutItem = (trip: TripDetail, id: number): TripDetail => ({
  ...trip,
  checklists: trip.checklists.filter((c) => c.id !== id),
});

export function useCreateChecklist(tripId: number) {
  return useTripMutation("createChecklist", tripId, {
    errorTitle: "체크리스트 추가 실패",
    optimistic: (trip, input) => ({
      ...trip,
      checklists: [
        ...trip.checklists,
        {
          id: input.tempId ?? makeOptimisticId(),
          text: input.text,
          category: input.category ?? null,
          done: input.done ?? false,
          order: trip.checklists.reduce((m, c) => Math.max(m, c.order), -1) + 1,
        },
      ],
    }),
  });
}

export function useUpdateChecklist(tripId: number) {
  return useTripMutation("updateChecklist", tripId, {
    errorTitle: "체크리스트 저장 실패",
    optimistic: (trip, { id, ...patch }) => ({
      ...trip,
      checklists: trip.checklists.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }),
    // 토글 깜빡임 방지 — 서버 진실 재확인 안 함
    refetch: false,
  });
}

export function useDeleteChecklist(tripId: number) {
  return useTripMutation("deleteChecklist", tripId, {
    errorTitle: "삭제 실패",
    optimistic: withoutItem,
  });
}

const checklistUndo = {
  find: (trip: TripDetail, id: number) => trip.checklists.find((c) => c.id === id),
  remove: withoutItem,
  restore: (cur: TripDetail, removed: Item): TripDetail => ({
    ...cur,
    checklists: [...cur.checklists, removed].sort((a, b) => a.order - b.order),
  }),
  title: (label: string) => `"${label}" 삭제됨`,
};

export function useDeleteChecklistWithUndo(tripId: number) {
  const commit = useDeleteChecklist(tripId).mutate;
  return useUndoDelete(tripId, { ...checklistUndo, commit });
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
