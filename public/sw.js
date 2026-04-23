// gotrip — 최소 service worker.
// - 정적 자산: stale-while-revalidate
// - API 응답: network-first (오프라인 시 마지막 성공 응답 fallback, 단 GET 만)
// - 실제 trip 데이터 읽기 캐시는 TanStack Query + IndexedDB persister 가 담당.
//   여기는 자산·쉘 수준만.

const VERSION = "v1";
const STATIC_CACHE = `gotrip-static-${VERSION}`;
const API_CACHE = `gotrip-api-${VERSION}`;

const SHELL_URLS = ["/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((c) => c.addAll(SHELL_URLS)).catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => !k.endsWith(VERSION))
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 크로스 오리진 (Google Maps 타일 등) 은 브라우저 기본에 맡김
  if (url.origin !== self.location.origin) return;

  // Next 정적 자산
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staleWhileRevalidate(STATIC_CACHE, req));
    return;
  }

  // API 요청: network-first
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(API_CACHE, req));
    return;
  }

  // 일반 문서: 네트워크 우선, 실패 시 쉘 fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match("/");
        return cached ?? new Response("Offline", { status: 503 });
      }),
    );
  }
});

async function staleWhileRevalidate(cacheName, req) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetchPromise = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone()).catch(() => undefined);
      return res;
    })
    .catch(() => cached ?? new Response("offline", { status: 503 }));
  return cached ?? fetchPromise;
}

async function networkFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone()).catch(() => undefined);
    return res;
  } catch {
    const cached = await cache.match(req);
    return cached ?? new Response("offline", { status: 503 });
  }
}
