"use client";

// TanStack Query + IndexedDB persister.
// 해외여행 현장에서 집 k3s 클러스터 접근 불가 상황에도 활성 trip 데이터가 뜨도록
// 읽기 캐시를 IndexedDB에 영속화한다 (CEO + Eng 리뷰 결정사항).
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { get, set, del } from "idb-keyval";
import { useState, useEffect } from "react";

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60, // 1분 — 같은 라우트 이동 시 재호출 방지
        gcTime: 1000 * 60 * 60 * 24 * 7, // 7일 — persister 용 long gc
        retry: 2,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 1,
      },
    },
  });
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
  // useState로 SSR·hydration 경계에서 한 인스턴스만 유지
  const [client] = useState(() => makeClient());
  const [persister, setPersister] = useState<ReturnType<typeof createAsyncStoragePersister> | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // persister는 브라우저에서만. SSR에서는 undefined.
    const p = createAsyncStoragePersister({
      storage: idbStorage,
      throttleTime: 1000,
      key: "gotrip-query-cache-v1",
    });
    setPersister(p);
    setReady(true);
  }, []);

  if (!ready || !persister) {
    // 첫 렌더는 그냥 children — hydration 완료 전까지 캐시 없이 정상 동작
    return <>{children}</>;
  }

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7일
        buster: "v1",
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
