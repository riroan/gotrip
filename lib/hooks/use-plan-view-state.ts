"use client";

// Plan 뷰의 localStorage 영속 상태 두 종류:
// - 드래그 힌트 노출 여부 (1회)
// - Day 박스 접기/펼치기 (trip 별)
import { useCallback, useEffect, useState } from "react";
import {
  COLLAPSE_KEY,
  DRAG_HINT_KEY,
} from "@/app/(app)/trips/[id]/plan-view-helpers";

export function usePlanHint() {
  const [hintOpen, setHintOpen] = useState(false);
  useEffect(() => {
    try {
      const seen = localStorage.getItem(DRAG_HINT_KEY);
      if (!seen) setHintOpen(true);
    } catch {
      // 프라이빗 모드 등 실패해도 UI 정상
    }
  }, []);
  const dismissHint = useCallback(() => {
    setHintOpen(false);
    try {
      localStorage.setItem(DRAG_HINT_KEY, "1");
    } catch {
      /* noop */
    }
  }, []);
  return { hintOpen, dismissHint };
}

export function useDayCollapse(tripId: number) {
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  useEffect(() => {
    try {
      const raw = localStorage.getItem(COLLAPSE_KEY(tripId));
      if (raw) setCollapsed(JSON.parse(raw));
    } catch {
      /* noop */
    }
  }, [tripId]);
  const toggleCollapse = useCallback(
    (dayId: number) => {
      setCollapsed((cur) => {
        const next = { ...cur, [dayId]: !cur[dayId] };
        try {
          localStorage.setItem(COLLAPSE_KEY(tripId), JSON.stringify(next));
        } catch {
          /* noop */
        }
        return next;
      });
    },
    [tripId],
  );
  return { collapsed, toggleCollapse };
}
