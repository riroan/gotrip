"use client";

// Plan 뷰의 localStorage 영속 상태 두 종류:
// - 드래그 힌트 노출 여부 (1회)
// - Day 박스 접기/펼치기 (trip 별)
import { useCallback, useMemo } from "react";
import {
  COLLAPSE_KEY,
  DRAG_HINT_KEY,
} from "@/app/(app)/trips/[id]/plan-view-helpers";
import { SSR_SENTINEL, useLocalStorageString } from "./use-local-storage";

export function usePlanHint() {
  const [seen, setSeen] = useLocalStorageString(DRAG_HINT_KEY);
  // 서버 렌더/hydration 중엔 닫힘 → 클라이언트에서 미확인일 때만 열림 (깜빡임 없음).
  const hintOpen = seen === null;
  const dismissHint = useCallback(() => setSeen("1"), [setSeen]);
  return { hintOpen, dismissHint };
}

// defaults: 사용자가 아직 손대지 않은 Day 의 기본 접힘 (예: 긴 여행에서 지난 날은 접힌 채로).
// 사용자가 펼치거나 접은 Day 는 저장값이 우선.
export function useDayCollapse(tripId: number, defaults: Record<number, boolean> = {}) {
  const [raw, setRaw] = useLocalStorageString(COLLAPSE_KEY(tripId));
  const stored = useMemo<Record<number, boolean>>(() => {
    if (!raw || raw === SSR_SENTINEL) return {};
    try {
      return JSON.parse(raw) as Record<number, boolean>;
    } catch {
      return {};
    }
  }, [raw]);
  const defaultsKey = JSON.stringify(defaults);
  const collapsed = useMemo<Record<number, boolean>>(
    () => ({ ...(JSON.parse(defaultsKey) as Record<number, boolean>), ...stored }),
    [defaultsKey, stored],
  );
  const toggleCollapse = useCallback(
    (dayId: number) => {
      setRaw(JSON.stringify({ ...collapsed, [dayId]: !collapsed[dayId] }));
    },
    [collapsed, setRaw],
  );
  // 긴 여행용 — 여러 Day 한 번에 접기/펼치기 (전체·주 단위)
  const setAllCollapsed = useCallback(
    (dayIds: number[], value: boolean) => {
      // 다른 Day 의 상태는 유지 (주 단위 접기에서도 쓰므로 덮어쓰지 않고 합침)
      setRaw(JSON.stringify({ ...collapsed, ...Object.fromEntries(dayIds.map((id) => [id, value])) }));
    },
    [collapsed, setRaw],
  );
  return { collapsed, toggleCollapse, setAllCollapsed };
}
