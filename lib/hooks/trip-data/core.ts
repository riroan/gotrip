// Trip 상세 데이터 형태 + 서버 호출 + 오프라인 내구성 mutation 레지스트리 (hook 아님).
// 서버가 getTripById 로 준 것을 그대로 캐시. dnd-kit 작업 중에는 TanStack Query 캐시가 진실 원천.
import type { StayOption } from "@/lib/schemas/stay-option";
import type { BudgetPlan } from "@/lib/budget-plan";
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import { UnreachableError, markUnreachable, ServerError } from "@/lib/connection";
import type { TripLayout } from "@/lib/schemas/layout";
import type { PlaceCreateInput, PlaceUpdateInput } from "@/lib/schemas/place";
import type { ExpenseCreateInput, ExpenseUpdateInput } from "@/lib/schemas/expense";

export type TripDetail = {
  id: number;
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
  coverColor: string | null;
  // 읽기 전용 공유 링크 토큰 (null = 공유 꺼짐). 주인에게만 내려감.
  shareToken: string | null;
  // 여행 예산 (선택)
  budgetAmount: number | null;
  budgetCurrency: string | null;
  // 항목별 예산 (분류 → 여행 전체 금액) — 예전 오프라인 캐시엔 없음
  budgetPlan?: BudgetPlan | null;
  // 숙소 후보 — 예전 오프라인 캐시엔 없음
  stayOptions?: StayOption[];
  // 지갑에 넣은 현금 누계 (현지 통화, 선택)
  walletCashIn?: number | null;
  notes: string | null;
  days: Array<{
    id: number;
    date: string;
    order: number;
    // 하루 이름 ("가마쿠라 당일치기") — 예전 오프라인 캐시엔 없음
    title?: string | null;
    notes: string | null;
    items: Array<{
      id: number;
      placeId: number;
      order: number;
      startTime: string | null;
      durationMin: number | null;
      memo: string | null;
      // 여행 기록 v2 — null 이면 미방문 / 미평가
      visitedAt: string | null;
      rating: number | null;
    }>;
  }>;
  places: Array<{
    id: number;
    name: string;
    alias: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    category: string | null;
    link: string | null;
    notes: string | null;
    googlePlaceId: string | null;
  }>;
  checklists: Array<{
    id: number;
    text: string;
    category: string | null;
    done: boolean;
    order: number;
  }>;
  bookings: Array<{
    id: number;
    kind: string;
    title: string;
    startAt: string;
    endAt: string | null;
    // true = 벽시계 시각 (lib/booking-time.ts 참고)
    localTime: boolean;
    location: string | null;
    code: string | null;
    notes: string | null;
  }>;
  // 여행 경비 — 통화별 합산만 (환산 없음)
  expenses: Array<{
    id: number;
    amount: number;
    currency: string;
    category: string | null;
    memo: string | null;
    cash?: boolean; // 현금 결제 (옛 캐시·공유 데이터엔 없을 수 있음)
    spentOn: string; // ISO, UTC 자정 (여행지 날짜)
  }>;
};

export type ChecklistInput = {
  text: string;
  category?: string | null;
  done?: boolean;
};

export type BookingKind = "flight" | "stay" | "transport" | "activity";

export type BookingInput = {
  kind: BookingKind;
  title: string;
  startAt: string; // ISO
  endAt?: string | null;
  location?: string | null;
  code?: string | null;
  notes?: string | null;
};

export const tripKey = (id: number) => ["trip", id] as const;

// ---- 내부 헬퍼 ----

// 표준 JSON API 호출. 에러 응답에서 `.error` 필드를 메시지로 추출,
// 빈 응답(예: 일부 DELETE) 은 undefined 반환.
export async function apiJson<T>(
  url: string,
  options: { method?: string; body?: unknown; onceKey?: string } = {},
): Promise<T> {
  const { method = "GET", body, onceKey } = options;
  // 저장은 20초 안에 답이 없으면 끊긴 걸로 — 브라우저는 1분 가까이 기다림. 두 번 가도 서버가 한 번만 만듦(onceKey)
  const init: RequestInit = { method, signal: method === "GET" ? undefined : AbortSignal.timeout?.(20_000) };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json", ...(onceKey && { "idempotency-key": onceKey }) };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init).catch((e: unknown) => {
    if (e instanceof DOMException && e.name === "TimeoutError") throw new UnreachableError(e.message, true);
    if (e instanceof TypeError) throw new UnreachableError(e.message);
    throw e;
  });
  // 앞단(프록시)이 서버 대신 답함 — 배포 중이거나 서버가 잠깐 죽음
  if (method !== "GET" && [502, 503, 504].includes(res.status)) throw new UnreachableError("server unreachable");
  // DB 가 잠깐 죽어도 500 — 거절한 게 아니라서 몇 번 더 보내 봄 (retryMutation)
  if (method !== "GET" && res.status >= 500) throw new ServerError("서버가 잠깐 이상해");
  // 세션이 끝났으면(다른 기기 로그아웃·비밀번호 변경·만료) 오류 토스트 대신 로그인 화면으로
  if (res.status === 401 && typeof window !== "undefined") {
    // 전체 새로고침이 의도 — 끊긴 세션의 메모리 캐시·대기열을 비우고 로그인 화면으로
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?error=session&next=${encodeURIComponent(location.pathname)}`);
    throw new Error("unauthenticated");
  }
  // 이미 지워진 걸 지움 — 답을 못 받고 다시 보냈거나 다른 기기에서 먼저 지움. 원하던 결과라 실패가 아님
  if (method === "DELETE" && res.status === 404) return undefined as T;
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(err?.error ?? `${method} ${url} failed`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// 낙관적 추가용 임시 식별자. 음수 단조감소 — 양수 서버 id 와 절대 충돌하지 않음.
// 서버 응답 도착 후 invalidate 로 실제 id 로 교체된다. 지금 시각부터 — 대기열에 남은 채 앱을 다시 열어도
// 예전 임시 id 와 겹치지 않게.
let _nextOptimisticId = -Date.now();
export function makeOptimisticId(): number {
  return _nextOptimisticId--;
}

// ---- 오프라인 내구성 mutation 레지스트리 ----
//
// 여행 중 신호가 없을 때 "다녀왔어 ✓" / 체크리스트 토글 등이 사라지지 않게:
// - networkMode 'online'(기본) 이라 오프라인이면 mutation 은 실패 대신 pause.
// - pause 된 mutation 은 query-client 의 persister 가 IndexedDB 에 함께 저장.
// - 앱이 iOS 에 의해 종료됐다가 다시 열려도, 복원 후 mutationKey 로 아래 함수를
//   찾아 재전송 (closure 는 직렬화 안 되므로 변수만으로 요청을 재구성할 수 있어야 함).
// - 같은 trip 의 mutation 은 scope 로 직렬 실행 → 순서 보존.
const MUT = "trip-mut" as const;

// 저장이 끝나기 전에(오프라인이면 한참) 이어서 배치를 바꾸면 두 번째 요청에도 '새 항목'이 들어 있어
// 같은 장소가 두 번 생겼음 → 첫 요청이 만든 진짜 id 를 기억했다가 뒤 요청을 보낼 때 바꿔 넣음.
// 여행별 요청은 순서대로 하나씩 나가므로 보내는 시점엔 앞 결과를 앎.
// 앱이 꺼졌다 켜져도 대기열·캐시(IndexedDB)엔 임시 id 가 남아 있어 짝도 같이 저장 — 안 그러면 다시 보낼 때 또 만들어짐.
const CREATED_KEY = "gotrip:created-items";
const createdItems = new Map<number, number>(readCreated());
function readCreated(): [number, number][] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CREATED_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite)) : [];
  } catch {
    return []; // 서버·프라이빗 모드
  }
}
function rememberCreated(list: { tempId: number; id: number }[]) {
  if (list.length === 0) return;
  for (const c of list) createdItems.set(c.tempId, c.id);
  try {
    localStorage.setItem(CREATED_KEY, JSON.stringify([...createdItems].slice(-300)));
  } catch {
    /* 저장 못 해도 이번 실행 동안은 메모리로 */
  }
}
/** 화면에서 넣은 항목(음수 id)이 저장된 뒤의 진짜 id */
export const savedItemId = (tempId: number) => createdItems.get(tempId);
export function resolveCreated(layout: TripLayout, known: ReadonlyMap<number, number>): TripLayout {
  return {
    days: layout.days.map((d) => ({
      ...d,
      items: d.items.flatMap((it) => {
        // 오프라인에서 새로 만든 장소 — 앞 요청이 만든 진짜 id 로. 끝내 못 만든 곳은 빼고 (같이 보내면 배치 전체가 거절됨)
        const placeId = it.placeId > 0 ? it.placeId : known.get(it.placeId);
        if (placeId == null) return [];
        const id = it.id == null && it.tempId != null ? known.get(it.tempId) : undefined;
        return [id == null ? { ...it, placeId } : { ...it, placeId, id, tempId: undefined }];
      }),
    })),
  };
}

/** onceKey: 새로 만드는 요청에 붙는 표 — 보냈는데 답을 못 받아(지하철) 다시 보내도 서버가 한 번만 만듦.
 *  tempId: 화면에 먼저 보인 임시 id(음수). itemTempId: 장소와 같이 그 Day 에 넣은 임시 일정 */
type Once = { onceKey?: string; tempId?: number; itemTempId?: number };
export const newOnceKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const CREATES = new Set<string>(["createPlace", "createChecklist", "createBooking", "createExpense"]);
/** 대기열에 저장되는 값에 넣어 둬야 앱을 껐다 켜도 같은 표로 다시 보냄 */
export const withOnceKey = <V>(name: string, vars: V): V =>
  CREATES.has(name) && vars && typeof vars === "object" && !("onceKey" in vars) ? { ...vars, onceKey: newOnceKey(), tempId: makeOptimisticId(), itemTempId: makeOptimisticId() } : vars;

/** 만든 것의 임시 id ↔ 진짜 id 를 기억 — 저장되기 전에 이어서 고친 요청이 제 짝을 찾게 */
const remember = async <T extends { id: number; dayItemId?: number | null }>(made: Promise<T>, { tempId, itemTempId }: Once): Promise<T> => {
  const row = await made;
  rememberCreated([
    ...(tempId != null && row?.id ? [{ tempId, id: row.id }] : []),
    ...(itemTempId != null && row?.dayItemId ? [{ tempId: itemTempId, id: row.dayItemId }] : []),
  ]);
  return row;
};
const BY_ID = /^(delete|update(Place|DayItem|Checklist|Booking|Expense)$)/;
/** 열어 둔 시트가 임시 id 를 들고 있는데 그 사이 저장됐으면 진짜 id 로 — 안 그러면 고친 게 화면에 바로 안 보임 */
export function withSavedId<V>(name: string, vars: V): V {
  if (!BY_ID.test(name)) return vars;
  if (typeof vars === "number") return (createdItems.get(vars) ?? vars) as V;
  if (!vars || typeof vars !== "object" || !("id" in vars)) return vars;
  const id = createdItems.get(vars.id as number);
  return id == null ? vars : { ...vars, id };
}
/** 아직 저장 전(음수)인 항목을 고칠 때 — 같은 여행의 저장은 차례로 나가므로 보내는 때엔 진짜 id 를 앎 */
function serverId(id: number): number {
  const real = id > 0 ? id : createdItems.get(id);
  if (real == null) throw new Error("먼저 만든 항목이 저장되지 않았어");
  return real;
}

export const tripMutationFns = {
  createPlace: (tripId: number, { onceKey, tempId, itemTempId, ...input }: Omit<PlaceCreateInput, "tripId"> & Once) =>
    remember(
      apiJson<TripDetail["places"][number]>(`/api/places`, { method: "POST", onceKey, body: { ...input, tripId } }),
      { tempId, itemTempId },
    ),
  updatePlace: (_tripId: number, { id, ...input }: { id: number } & PlaceUpdateInput) =>
    apiJson<TripDetail["places"][number]>(`/api/places/${serverId(id)}`, {
      method: "PATCH",
      body: input,
    }),
  deletePlace: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/places/${serverId(id)}`, { method: "DELETE" });
    return id;
  },
  updateDayItem: (
    _tripId: number,
    {
      id,
      ...patch
    }: {
      id: number;
      startTime?: string | null;
      durationMin?: number | null;
      memo?: string | null;
      visitedAt?: string | null;
      rating?: number | null;
    },
  ) =>
    apiJson<unknown>(`/api/day-items/${serverId(id)}`, { method: "PATCH", body: patch }),
  deleteDayItem: async (_tripId: number, id: number) => {
    await apiJson<unknown>(`/api/day-items/${serverId(id)}`, { method: "DELETE" });
    return id;
  },
  updateDayNotes: (
    _tripId: number,
    { id, notes }: { id: number; notes: string | null },
  ) => apiJson<unknown>(`/api/days/${id}`, { method: "PATCH", body: { notes } }),
  updateDayTitle: (_tripId: number, { id, title }: { id: number; title: string | null }) =>
    apiJson<unknown>(`/api/days/${id}`, { method: "PATCH", body: { title } }),
  layout: async (tripId: number, layout: TripLayout) => {
    const res = await apiJson<{ created?: Array<{ tempId: number; id: number }> }>(`/api/trips/${tripId}/layout`, {
      method: "PATCH",
      body: resolveCreated(layout, createdItems),
    });
    rememberCreated(res?.created ?? []);
    return layout;
  },
  createChecklist: (tripId: number, { onceKey, tempId, itemTempId, ...input }: ChecklistInput & Once) =>
    remember(
      apiJson<TripDetail["checklists"][number]>(`/api/checklist`, { method: "POST", onceKey, body: { ...input, tripId } }),
      { tempId, itemTempId },
    ),
  updateChecklist: (
    _tripId: number,
    {
      id,
      ...patch
    }: { id: number; text?: string; category?: string | null; done?: boolean },
  ) =>
    apiJson<TripDetail["checklists"][number]>(`/api/checklist/${serverId(id)}`, {
      method: "PATCH",
      body: patch,
    }),
  deleteChecklist: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/checklist/${serverId(id)}`, { method: "DELETE" });
    return id;
  },
  createBooking: (tripId: number, { onceKey, tempId, itemTempId, ...input }: BookingInput & Once) =>
    remember(
      apiJson<TripDetail["bookings"][number]>(`/api/booking`, { method: "POST", onceKey, body: { ...input, tripId } }),
      { tempId, itemTempId },
    ),
  updateBooking: (
    _tripId: number,
    { id, ...patch }: { id: number } & Partial<BookingInput>,
  ) =>
    apiJson<TripDetail["bookings"][number]>(`/api/booking/${serverId(id)}`, {
      method: "PATCH",
      body: patch,
    }),
  updateTripBudget: (tripId: number, budget: { amount: number; currency: string; plan?: BudgetPlan | null } | null) =>
    apiJson<unknown>(`/api/trips/${tripId}`, {
      method: "PATCH",
      body: { budgetAmount: budget?.amount ?? null, budgetCurrency: budget?.currency ?? null, budgetPlan: budget?.plan ?? null },
    }),
  // 절대값으로 보냄 — 오프라인 대기열이 재전송해도 두 번 더해지지 않게
  updateTripWallet: (tripId: number, walletCashIn: number | null) =>
    apiJson<unknown>(`/api/trips/${tripId}`, { method: "PATCH", body: { walletCashIn } }),
  // 목록을 통째로 보냄 — 대기열이 다시 보내도 같은 결과
  updateStayOptions: (tripId: number, stayOptions: StayOption[]) =>
    apiJson<unknown>(`/api/trips/${tripId}`, { method: "PATCH", body: { stayOptions } }),
  updateTripTimezone: (tripId: number, timezone: string) =>
    apiJson<unknown>(`/api/trips/${tripId}`, { method: "PATCH", body: { timezone } }),
  updateTripNotes: (tripId: number, notes: string | null) =>
    apiJson<unknown>(`/api/trips/${tripId}`, { method: "PATCH", body: { notes } }),
  createExpense: (tripId: number, { onceKey, tempId, itemTempId, ...input }: Omit<ExpenseCreateInput, "tripId"> & Once) =>
    remember(
      apiJson<TripDetail["expenses"][number]>(`/api/expenses`, { method: "POST", onceKey, body: { ...input, tripId } }),
      { tempId, itemTempId },
    ),
  updateExpense: (_tripId: number, { id, ...patch }: { id: number } & ExpenseUpdateInput) =>
    apiJson<unknown>(`/api/expenses/${serverId(id)}`, { method: "PATCH", body: patch }),
  deleteExpense: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/expenses/${serverId(id)}`, { method: "DELETE" });
    return id;
  },
  deleteBooking: async (_tripId: number, id: number) => {
    await apiJson<void>(`/api/booking/${serverId(id)}`, { method: "DELETE" });
    return id;
  },
};

type MutFns = typeof tripMutationFns;
export type MutName = keyof MutFns;
export type MutVars<K extends MutName> = Parameters<MutFns[K]>[1];
export type MutData<K extends MutName> = Awaited<ReturnType<MutFns[K]>>;

// 서버에 안 닿으면 버리지 않고 대기열에 둠 — 두 번째 실패에 오프라인으로 바꿔 멈췄다가 닿으면 이어서 보냄.
// 서버가 받고 거절한 것(4xx 등)은 한 번만 더.
// 500 은 여섯 번(1분쯤)까지 — DB 가 죽었으면 두드려 보기(/api/health)가 503 이라 살아날 때까지 횟수가 안 줄고,
// 그 요청만 늘 500 이면 뒤에 밀린 저장을 끝없이 막지 않게 그만둠.
export function retryMutation(count: number, err: Error): boolean {
  if (err.message === "unauthenticated") return true; // 로그인 화면으로 가는 중 — 버리지 않고 남겨 다시 로그인하면 보냄
  if (err instanceof ServerError) {
    if (count >= 1 && count < 6) markUnreachable();
    return count < 6;
  }
  if (!(err instanceof UnreachableError)) return count < 1;
  if (count >= 1 || err.timedOut) markUnreachable();
  return true;
}

/** 이 여행에 아직 안 끝난 저장 수 */
export const pendingFor = (client: QueryClient, tripId: number) =>
  client.isMutating({ predicate: (m) => m.options.mutationKey?.[0] === MUT && m.options.mutationKey[2] === tripId });

// 저장이 여럿 밀려 있을 때 하나 끝날 때마다 다시 가져오면, 아직 안 보낸 것들이 화면에서 사라졌다 다시 나타남 → 다 끝난 뒤 한 번만.
const needsRefetch = new Set<number>();
/** 저장 하나가 끝났을 때(onSettled 안에서 — 자기 자신은 아직 pending 으로 셈) */
export function refetchTripAfter(client: QueryClient, tripId: number, refetch = true): void {
  if (refetch) needsRefetch.add(tripId);
  if (pendingFor(client, tripId) > 1 || !needsRefetch.delete(tripId)) return;
  // 이 저장이 '끝남'으로 바뀐 다음에 — 지금 부르면 fetchTrip 이 아직 보내는 중인 줄 알고 화면 값을 돌려줌
  setTimeout(() => void client.invalidateQueries({ queryKey: tripKey(tripId) }), 0);
}

// 지우고 '되돌리기'를 기다리는 5초 — 아직 서버엔 있어서, 그 사이 다시 받으면 지운 게 되살아났음
const hidden = new Map<number, Set<(trip: TripDetail) => TripDetail>>();
/** 서버에서 받은 값에서도 빼 둠. 삭제를 보냈거나 되돌렸으면 돌려받은 함수를 부름 */
export function hideUntilSent(tripId: number, remove: (trip: TripDetail) => TripDetail): () => void {
  const set = hidden.get(tripId) ?? new Set();
  hidden.set(tripId, set.add(remove));
  return () => void set.delete(remove);
}
const withoutHidden = (tripId: number, trip: TripDetail) => [...(hidden.get(tripId) ?? [])].reduce((t, remove) => remove(t), trip);

/** 여행 조회 — 아직 안 보낸 저장이 있으면 서버 값으로 덮지 않고 화면의 값을 그대로 (다 보낸 뒤 다시 가져옴) */
export async function fetchTrip(client: QueryClient, tripId: number): Promise<TripDetail> {
  const cached = client.getQueryData<TripDetail>(tripKey(tripId));
  if (cached && pendingFor(client, tripId) > 0) {
    needsRefetch.add(tripId);
    return cached;
  }
  needsRefetch.add(tripId); // 받는 도중 저장하면 이 조회는 버려짐 — 그 저장이 끝난 뒤 다시 받게
  const fresh = await apiJson<TripDetail>(`/api/trips/${tripId}`);
  // 받는 사이 화면에서 바꾼 게 있으면(드래그 등) 그 전 모습인 응답으로 되돌리지 않음
  if (pendingFor(client, tripId) > 0) return client.getQueryData<TripDetail>(tripKey(tripId)) ?? fresh;
  needsRefetch.delete(tripId);
  return withoutHidden(tripId, fresh);
}

/** 서버가 방금 그린 여행이 기기에 있던 것보다 새것이면 그걸로 (안 보낸 저장이 있으면 화면 값 그대로) */
export function adoptRendered(client: QueryClient, tripId: number, rendered: TripDetail, renderedAt?: number): void {
  const state = client.getQueryState(tripKey(tripId));
  // 다시 받기로 표시된 것은 그대로 — 그 화면은 방금 끝난 저장보다 먼저 읽어 간 것일 수 있음 (적은 경비가 사라져 보임)
  if (!renderedAt || !state?.dataUpdatedAt || state.isInvalidated || renderedAt <= state.dataUpdatedAt || pendingFor(client, tripId) > 0) return;
  client.setQueryData<TripDetail>(tripKey(tripId), withoutHidden(tripId, rendered), { updatedAt: renderedAt });
  // 기기 시계가 틀리면 어느 쪽이 새것인지 못 믿음 — 뒤에서 한 번 확인
  void client.invalidateQueries({ queryKey: tripKey(tripId) });
}

/** 앱을 다시 켠 뒤 이어 보낸 저장이 끝내 거절됐을 때 — 화면에 알릴 곳(OfflineIndicator)이 듣는 이벤트 */
export const UNSENT_FAILED = "gotrip:unsent-failed";

// 각 hook 공통: key(재개용 식별) + fn + scope(직렬화).
export function mutOpts<K extends MutName>(name: K, tripId: number) {
  const fn = tripMutationFns[name] as (
    tripId: number,
    vars: Parameters<MutFns[K]>[1],
  ) => Promise<MutData<K>>;
  return {
    mutationKey: [MUT, name, tripId] as const,
    mutationFn: (vars: Parameters<MutFns[K]>[1]) => fn(tripId, vars),
    scope: { id: `trip-${tripId}` },
    retry: retryMutation,
  };
}

// QueryClient 생성 직후 1회. 앱 재시작 후 복원된 paused mutation 은 hook 의 closure 가
// 없으므로 이 defaults 의 mutationFn / onSettled 로 실행된다.
export function registerTripMutationDefaults(client: QueryClient) {
  for (const name of Object.keys(tripMutationFns) as MutName[]) {
    client.setMutationDefaults([MUT, name], {
      mutationFn: (vars: unknown, ctx) => {
        const tripId = Number(ctx.mutationKey?.[2]);
        return (
          tripMutationFns[name] as (t: number, v: unknown) => Promise<unknown>
        )(tripId, vars);
      },
      retry: retryMutation,
      onError: () => {
        if (typeof window !== "undefined") window.dispatchEvent(new Event(UNSENT_FAILED));
      },
      onSettled: (_d, _e, _v, _r, ctx) => {
        const tripId = Number(ctx.mutationKey?.[2]);
        if (Number.isFinite(tripId)) void refetchTripAfter(client, tripId);
      },
    });
  }
}

// 다이얼로그 저장 헬퍼. 오프라인이면 mutation 이 pause 되어 promise 가 온라인 복귀까지
// resolve 되지 않음 → await 하면 시트가 "저장 중" 으로 멈춤. 낙관적 업데이트는 이미
// 반영됐으니 오프라인이면 기다리지 않고 바로 반환(= 시트 닫기).
export async function settleUnlessOffline<T>(p: Promise<T>): Promise<void> {
  p.catch(() => undefined);
  if (!onlineManager.isOnline()) return;
  // 저장하는 사이 끊긴 게 드러나거나 응답이 5초 넘게 없으면(지하철) 거기서 그만 기다림 —
  // 화면엔 이미 반영됐고 대기열이 이어받음. 나중에 거절되면 토스트로 알림
  let stop = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cut = new Promise<void>((done) => {
    timer = setTimeout(done, 5_000);
    stop = onlineManager.subscribe((online) => {
      if (!online) done();
    });
  });
  try {
    await Promise.race([p, cut]);
  } finally {
    stop();
    clearTimeout(timer);
  }
}

// 버튼 disable 용 — paused(오프라인 대기) 는 "진행 중" 으로 보지 않음.
export function isBusy(m: { isPending: boolean; isPaused: boolean }) {
  return m.isPending && !m.isPaused;
}
