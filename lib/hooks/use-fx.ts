"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "./use-hydrated";
import { lastRates, type KrwRates } from "@/lib/fx";

// 원화 이외 통화가 있을 때만 요청. 실패하면 {} → 환산 표시 생략.
export function useKrwRates(currencies: string[]): KrwRates | null {
  const foreign = [...new Set(currencies.filter((c) => c !== "KRW"))].sort();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["fx-krw", foreign.join(",")],
    enabled: foreign.length > 0,
    // 빈 결과(오프라인·외부 API 실패)는 1분 뒤 다시 시도, 받은 환율은 6시간 유지
    staleTime: (q) => (Object.keys(q.state.data ?? {}).length > 0 ? 6 * 60 * 60 * 1000 : 60 * 1000),
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
    // 오프라인이어도 바로 돌려서 전에 받은 환율을 씀 (기본은 연결될 때까지 멈춤)
    networkMode: "always",
    queryFn: async () => {
      const last = () => lastRates(qc.getQueriesData<KrwRates>({ queryKey: ["fx-krw"] }).map(([, r]) => r), foreign);
      try {
        const res = await fetch(`/api/fx?cur=${foreign.join(",")}`);
        if (!res.ok) return last();
        const { rates } = (await res.json()) as { rates: KrwRates };
        return { ...last(), ...rates };
      } catch {
        // 오프라인 — '불러오는 중'에 멈춰 있지 않게 전에 받은 값(없으면 빈 결과)
        return last();
      }
    },
  });
  return (useHydrated() && data) || null; // 첫 그림은 서버와 같게 (use-weather 와 같은 까닭)
}
