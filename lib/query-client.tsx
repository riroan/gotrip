"use client";

// TanStack Query + IndexedDB persister.
// QueryClientProvider 는 항상 자식들에 컨텍스트 공급 (SSR·hydration 경계 무관).
// persister 는 브라우저 환경에서 useEffect 로 뒤늦게 부착 (없어도 앱 정상 동작).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { get, set, del } from "idb-keyval";
import { useState, useEffect } from "react";
import { QUERY_CACHE_KEY } from "@/lib/clear-device-data";
import { registerTripMutationDefaults } from "@/lib/hooks/use-trip-data";

// fetch 자체가 throw (TypeError) = 네트워크 단절. 로밍·지하철처럼 navigator.onLine 은 true 인데
// 실제로는 안 붙는 구간이 흔해서 이 경우만 넉넉히 재시도. HTTP 에러(4xx/5xx)는 1회.
function isNetworkError(err: unknown) {
  return err instanceof TypeError;
}

function makeClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60, // 1분
        gcTime: 1000 * 60 * 60 * 24 * 7, // 7일 (persister 보존 기간과 동일)
        retry: 2,
        // iOS 홈 화면 앱은 백그라운드에서 오래 살아 있다가 복귀 — 복귀(visibilitychange)
        // 시 stale 쿼리를 다시 가져와 다른 기기에서 고친 내용이 보이게.
        refetchOnWindowFocus: true,
      },
      mutations: {
        retry: (count, err) => (isNetworkError(err) ? count < 4 : count < 1),
      },
    },
  });
  // 앱 재시작 후 복원된 paused mutation 이 실행될 수 있도록 복원 전에 등록.
  registerTripMutationDefaults(client);
  return client;
}

// idb-keyval 을 AsyncStorage 인터페이스로 어댑팅
const idbStorage = {
  getItem: async (key: string) => (await get<string>(key)) ?? null,
  setItem: async (key: string, value: string) => {
    await set(key, value);
  },
  removeItem: async (key: string) => {
    await del(key);
  },
};

export function QueryProvider({ children }: { children: React.ReactNode }) {
  // useState 로 렌더 간 QueryClient 싱글톤 유지
  const [client] = useState(() => makeClient());

  // persister 는 브라우저 사이드에서만 부착.
  // persistQueryClient 는 [unsubscribe, restorePromise] 반환.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const persister = createAsyncStoragePersister({
      storage: idbStorage,
      throttleTime: 1000,
      key: QUERY_CACHE_KEY,
    });
    const [unsubscribe, restored] = persistQueryClient({
      queryClient: client,
      persister,
      maxAge: 1000 * 60 * 60 * 24 * 7,
      buster: "v1",
      // 기본값(paused mutation 만 저장)을 명시 — 오프라인 중 저장 대기열이 앱 종료를 버팀.
      dehydrateOptions: {
        shouldDehydrateMutation: (m) => m.state.isPaused,
      },
    });
    // 지난 세션에서 못 보낸 저장이 복원됐으면 바로 재전송 (오프라인이면 다시 pause →
    // 온라인 복귀 시 QueryClient 가 자동 재개).
    restored
      .then(() => client.resumePausedMutations())
      .catch(() => undefined);
    return () => {
      unsubscribe?.();
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
