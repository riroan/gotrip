// gotrip — service worker.
// - 정적 자산 (/_next/static): stale-while-revalidate
// - API 응답: network-first (오프라인 시 마지막 성공 응답 fallback, 단 GET 만)
// - 페이지 HTML (홈, 여행 상세): network-first + URL 별 캐시
//   → 해외 로밍 끊김·비행기 모드에서 앱을 새로 켜도 마지막으로 본 여행 화면이 열림.
// - 실제 trip 데이터 읽기 캐시는 TanStack Query + IndexedDB persister 가 담당.
//   여기는 그 데이터를 띄울 "페이지 껍데기" 를 보장하는 역할.

const VERSION = "v2";
const STATIC_CACHE = `gotrip-static-${VERSION}`;
const API_CACHE = `gotrip-api-${VERSION}`;
const PAGE_CACHE = `gotrip-pages-${VERSION}`;

// 오프라인용으로 HTML 을 보관할 경로. 편집·생성 폼은 오프라인에서 의미 없으므로 제외.
const CACHEABLE_PAGE = /^\/(trips\/\d+)?$/;

// 같은 페이지를 짧은 간격으로 반복 워밍하지 않도록 (SW 가 재시작되면 초기화돼도 무방).
const WARM_INTERVAL_MS = 5 * 60 * 1000;
const warmedAt = new Map();
// 로그아웃할 때마다 +1 — 그 전에 받기 시작한 것이 지운 뒤에 다시 저장되지 않게
let era = 0;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("gotrip-") && !k.endsWith(VERSION))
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

  // 백업 내려받기·PDF 는 캐시에 남기지 않음 (전체 데이터 사본이 기기 캐시에 쌓이지 않게)
  if (url.pathname === "/api/export" || url.pathname.endsWith("/pdf")) return;

  // API 요청: network-first
  if (url.pathname.startsWith("/api/")) {
    // 여행 데이터는 기기(IndexedDB)에 더 새 사본이 있음 — 저장해 둔 옛 응답을 200 으로 주면 방금 저장한 게 화면에서 사라졌음
    if (/^\/api\/trips\/\d+$/.test(url.pathname)) return;
    event.respondWith(networkFirst(API_CACHE, req));
    return;
  }

  // 문서 이동: 네트워크 우선, 실패 시 같은 URL 의 캐시 → 홈 캐시 → 오프라인 안내.
  // (앱 안 Link 이동은 RSC fetch 라 여기 안 옴. 오프라인이면 Next 가 RSC 실패 시
  //  브라우저 이동으로 fallback 하므로 결국 이 경로로 들어온다.)
  if (req.mode === "navigate") {
    event.respondWith(launchSuffix(url) === null ? networkFirstPage(event) : launch(event, url));
    return;
  }

  // 앱 안 이동(RSC) — 응답이 안 오면 끊긴 것으로 답해서 위의 브라우저 이동(저장해 둔 화면)으로 넘어가게.
  // 보고 있는 화면을 새로 고치는 것이면 그냥 기다림 — 끊긴 것으로 답하면 화면이 통째로 다시 열려 쓰던 글이 사라짐.
  if (req.headers.has("rsc") && CACHEABLE_PAGE.test(url.pathname) && !isCurrentPage(req, url)) {
    event.respondWith(rscOrPage(req));
  }
});

// 클라이언트(lib/sw-register.tsx)가 라우트 변경마다 보내는 메시지.
// - cache-page: 앱 안 이동으로 들어온 페이지도 오프라인용 HTML 을 확보.
// - cache-assets: 서비스워커가 붙기 전에 받은 코드·글꼴 (첫 방문).
// - clear-user-data: 로그인 화면 진입(로그아웃·세션 만료) 시 사용자 데이터 캐시 삭제.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "cache-page" && typeof data.path === "string") {
    event.waitUntil(Promise.all([warmPage(data.path), learnLaunch(data.path === "/")]));
  } else if (data.type === "cache-assets" && Array.isArray(data.urls)) {
    const own = data.urls.filter((u) => typeof u === "string" && u.startsWith(`${self.location.origin}/_next/static/`));
    event.waitUntil(saveAssets(own));
  } else if (data.type === "clear-user-data") {
    warmedAt.clear();
    era++;
    event.waitUntil(
      Promise.all([caches.delete(PAGE_CACHE), caches.delete(API_CACHE)]),
    );
  }
});

// 쿼리스트링(?flash=created 등) 은 무시하고 경로 단위로 캐시.
function pageKey(href) {
  const u = new URL(href, self.location.origin);
  return `${u.origin}${u.pathname}`;
}

function isCacheablePage(href, res) {
  const u = new URL(href, self.location.origin);
  if (!CACHEABLE_PAGE.test(u.pathname)) return false;
  // 단축어가 금액을 채워 연 화면 — 남겨 두면 다음에 열 때 지난 금액이 또 채워짐
  if (u.searchParams.has("record") || u.searchParams.has("spot")) return false;
  // redirected = 세션 만료로 /login 으로 튕긴 응답 → 저장하면 안 됨.
  if (!res.ok || res.redirected || res.type !== "basic") return false;
  return (res.headers.get("content-type") || "").includes("text/html");
}

// 지하철처럼 신호는 있는데 응답이 안 오는 곳 — 끊긴 게 아니라 fetch 가 1분 가까이 안 끝나서 흰 화면이었음.
// 4초 기다려 보고 저장해 둔 화면으로. 한 번 그랬으면 30초 동안은 덜 기다림 (화면 옮길 때마다 4초씩 멈추지 않게).
const SLOW_MS = 4000;
const STILL_SLOW_MS = 1500;
// 저장해 둔 화면(홈·여행)은 열리면 스스로 새로 받으니 조금만 기다림
const SAVED_MS = 700;
let slowAt = 0;
/** 제때 온 응답, 늦으면 undefined. 네트워크 오류는 그대로 throw */
async function inTime(live, patience = SLOW_MS) {
  const wait = Date.now() - slowAt < 30_000 ? Math.min(STILL_SLOW_MS, patience) : patience;
  let timer;
  const late = new Promise((done) => (timer = setTimeout(done, wait)));
  live.then(() => (slowAt = 0), () => undefined);
  try {
    const res = await Promise.race([live, late]);
    if (!res) slowAt = Date.now();
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function networkFirstPage(event) {
  const req = event.request;
  const cache = await caches.open(PAGE_CACHE);
  const key = pageKey(req.url);
  const live = fetch(req).then((res) => {
    if (isCacheablePage(req.url, res)) {
      warmedAt.set(key, Date.now());
      event.waitUntil(savePage(key, res.clone()));
    } else if (res.status === 404) event.waitUntil(cache.delete(key)); // 지운 여행
    return res;
  });
  // 저장해 둔 화면을 먼저 보여 줘도 받던 건 끝까지 받아 다음에 쓰게
  event.waitUntil(live.catch(() => undefined));
  try {
    const first = await inTime(live, SAVED_MS);
    // 같은 주소로 저장해 둔 화면이 있을 때만 — 없으면 끝까지 기다림
    return first ?? (await cache.match(key)) ?? (await live);
  } catch {
    const cached = await cache.match(key);
    if (cached) return cached;
    // 단축어인데 어느 여행인지 모름 → 저장해 둔 홈에서 고르게. 다른 화면(설정·편집)은 홈을 그 주소인 척 보여 주지 않음
    if (new URL(key).pathname.startsWith("/go/") && (await cache.match(pageKey("/")))) return Response.redirect(`${self.location.origin}/`, 302);
    return offlinePage();
  }
}

// 앱 아이콘(/?source=pwa)·단축어(/go/…)는 서버가 '지금 여행' 으로 넘겨 줌 — 신호가 없으면 그걸 몰라서 홈 목록이 열렸음.
// 어느 여행인지 기억해 뒀다가 바로 넘김 (신호가 있어도 서버에 한 번 덜 물어봄).
const LAUNCH_KEY = `${self.location.origin}/__launch`;
const GO = { "/go/record": "?record=1", "/go/today": "?tab=today", "/go/buy": "?tab=checklist", "/go/spot": "?spot=1" };
/** 그 주소가 넘어갈 곳의 뒷부분, 그런 주소가 아니면 null */
function launchSuffix(url) {
  if (url.pathname === "/") return url.searchParams.get("source") === "pwa" ? "" : null;
  const go = GO[url.pathname];
  if (!go) return null;
  // 단축어가 채워 보낸 금액·메모, 공유해 온 장소
  return /^\/go\/(?:record|spot)$/.test(url.pathname) && url.search.length > 1 ? `${go}&${url.search.slice(1)}` : go;
}

async function launch(event, url) {
  const cache = await caches.open(PAGE_CACHE);
  const trip = await cache.match(LAUNCH_KEY).then((r) => r?.json()).catch(() => null);
  event.waitUntil(learnLaunch(true));
  try {
    // 여행 마지막 날이 지났으면 서버에 물어봄
    if (trip && (await cache.match(pageKey(trip.path))) && todayIn(trip.timezone) <= trip.last)
      return Response.redirect(`${self.location.origin}${trip.path}${launchSuffix(url)}`, 302);
  } catch {
    // 이 기기가 모르는 시간대 등 — 여기서 넘어지면 앱이 아예 안 켜짐
  }
  return networkFirstPage(event);
}

/** 그 시간대의 오늘 YYYY-MM-DD */
function todayIn(timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

async function learnLaunch(now = false) {
  if (!now && Date.now() - (warmedAt.get(LAUNCH_KEY) ?? 0) < WARM_INTERVAL_MS) return;
  warmedAt.set(LAUNCH_KEY, Date.now());
  const born = era;
  try {
    const res = await fetch("/go/current", { credentials: "same-origin" });
    if (!res.ok && res.status !== 401) return;
    const trip = res.ok && !res.redirected ? await res.json() : null;
    if (born !== era) return;
    const cache = await caches.open(PAGE_CACHE);
    if (!trip) return void (await cache.delete(LAUNCH_KEY));
    await cache.put(LAUNCH_KEY, Response.json(trip));
    // 홈만 보고 지하철에 타도 여행이 열리게
    await warmPage(trip.path);
    // 아이콘으로 켜면 여행으로 바로 가서 홈을 볼 일이 없음 — 신호 없는 곳에서 뒤로 눌러도 열리게
    await warmPage("/");
  } catch {
    warmedAt.delete(LAUNCH_KEY); // 오프라인 — 다음 기회에
  }
}

/** 요청을 보낸 화면이 바로 그 주소인지 (보낸 곳을 모르면 새로고침으로 봄 — 기다리기만 하면 되니까) */
function isCurrentPage(req, url) {
  try {
    return new URL(req.referrer).pathname === url.pathname;
  } catch {
    return true;
  }
}

async function rscOrPage(req) {
  const live = fetch(req);
  const first = await inTime(live);
  if (first) return first;
  const cache = await caches.open(PAGE_CACHE);
  return (await cache.match(pageKey(req.url))) ? Response.error() : live;
}

async function warmPage(path) {
  const key = pageKey(path);
  if (!CACHEABLE_PAGE.test(new URL(key).pathname)) return;
  const last = warmedAt.get(key) ?? 0;
  if (Date.now() - last < WARM_INTERVAL_MS) return;
  warmedAt.set(key, Date.now());
  try {
    const res = await fetch(key, {
      credentials: "same-origin",
      headers: { accept: "text/html" },
    });
    if (isCacheablePage(key, res)) {
      if (!(await savePage(key, res))) warmedAt.delete(key);
    } else if (res.status === 404) await (await caches.open(PAGE_CACHE)).delete(key);
  } catch {
    // 오프라인 — 다음 기회에.
    warmedAt.delete(key);
  }
}

/** 화면이 쓰는 코드·글꼴을 먼저 다 받고 나서 화면을 바꿈 — 화면만 새것이고 코드가 없으면 신호 없는 곳에서 눌러도 반응이 없음 */
async function savePage(key, res) {
  const born = era;
  try {
    const html = await res.clone().text();
    const ready = await saveAssets(html.match(/\/_next\/static\/[\w./~-]+\.(?:js|css|woff2)/g) ?? []);
    if (!ready || born !== era) return false;
    await (await caches.open(PAGE_CACHE)).put(key, res);
    return true;
  } catch {
    return false; // 받다가 끊김 — 있던 화면을 그대로 둠
  }
}

/** 받다가 끊긴 게 있으면 false (서버에 없는 파일은 세지 않음) */
async function saveAssets(urls) {
  const cache = await caches.open(STATIC_CACHE);
  const done = await Promise.all([...new Set(urls)].map(async (url) => {
    if (await cache.match(url)) return true;
    const res = await fetch(url).catch(() => null);
    if (res?.ok) await cache.put(url, res);
    return !!res && res.status < 500;
  }));
  return done.every(Boolean);
}

function offlinePage() {
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark"><title>gotrip — 오프라인</title>
<style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;
background:#0a111e;color:#e6ebf5;font-family:-apple-system,system-ui,sans-serif;text-align:center;padding:24px}
button{margin-top:20px;padding:12px 20px;border-radius:12px;border:1px solid #2a3550;background:#141d2e;color:inherit;font-size:16px}</style>
</head><body><div><h1 style="font-size:20px">오프라인이야</h1>
<p style="opacity:.7;font-size:15px">이 화면은 아직 저장되지 않았어.<br>신호가 잡히면 저절로 열려.</p>
<button onclick="location.reload()">다시 시도</button> <button onclick="location.href='/'">홈으로</button></div>
<script>if(location.pathname==="/")document.querySelectorAll("button")[1].remove();
setInterval(()=>fetch("/api/health",{method:"HEAD",cache:"no-store"}).then((r)=>r.ok&&location.reload()).catch(()=>{}),5000)</script></body></html>`;
  return new Response(html, {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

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
    // 서버가 남기지 말라고 한 응답(캘린더 파일 등)은 기기에 안 쌓음
    const keep = res.ok && !(res.headers.get("cache-control") || "").includes("no-store");
    if (keep) cache.put(req, res.clone()).catch(() => undefined);
    return res;
  } catch {
    const cached = await cache.match(req);
    return cached ?? new Response("offline", { status: 503 });
  }
}
