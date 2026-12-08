"use client";

import { useQuery } from "@tanstack/react-query";
import type { KrwRates } from "@/lib/fx";

// 원화 이외 통화가 있을 때만 요청. 실패하면 {} → 환산 표시 생략.
export function useKrwRates(currencies: string[]): KrwRates | null {
  const foreign = [...new Set(currencies.filter((c) => c !== "KRW"))].sort();
  const { data } = useQuery({
    queryKey: ["fx-krw", foreign.join(",")],
    enabled: foreign.length > 0,
    staleTime: 6 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const res = await fetch(`/api/fx?cur=${foreign.join(",")}`);
      if (!res.ok) return {} as KrwRates;
      return ((await res.json()) as { rates: KrwRates }).rates;
    },
  });
  return data ?? null;
}
