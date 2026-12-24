import { afterEach, describe, it } from "node:test";
import { expect } from "./expect";
import {
  QueryClient,
  MutationObserver,
  onlineManager,
  dehydrate,
  hydrate,
} from "@tanstack/react-query";
import { registerTripMutationDefaults, tripMutationFns } from "@/lib/hooks/use-trip-data";

const realFetch = globalThis.fetch;
afterEach(() => {
  onlineManager.setOnline(true);
  globalThis.fetch = realFetch;
});

describe("offline mutation queue", () => {
  it("persists paused mutations and replays them in order after restart", async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url} ${init.body ?? ""}`);
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    // 세션 1: 오프라인
    onlineManager.setOnline(false);
    const c1 = new QueryClient();
    registerTripMutationDefaults(c1);
    const mutate = (name: keyof typeof tripMutationFns, vars: unknown) => {
      const o = new MutationObserver(c1, {
        mutationKey: ["trip-mut", name, 7],
        mutationFn: (v: unknown) =>
          (tripMutationFns[name] as (t: number, v: unknown) => Promise<unknown>)(7, v),
        scope: { id: "trip-7" },
      });
      o.mutate(vars as never).catch(() => {});
    };
    mutate("updateDayItem", { id: 11, visitedAt: "2026-12-06T10:00:00Z" });
    mutate("updateChecklist", { id: 3, done: true });
    mutate("layout", { days: [] });
    await new Promise((r) => setTimeout(r, 10));
    expect(calls).toHaveLength(0);
    const snapshot = JSON.parse(
      JSON.stringify(dehydrate(c1, { shouldDehydrateMutation: (m) => m.state.isPaused })),
    );
    expect(snapshot.mutations).toHaveLength(3);

    // 세션 2: 앱 재시작(closure 없음) → 복원 → 온라인
    const c2 = new QueryClient();
    registerTripMutationDefaults(c2);
    hydrate(c2, snapshot);
    onlineManager.setOnline(true);
    await c2.resumePausedMutations();
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([
      'PATCH /api/day-items/11 {"visitedAt":"2026-12-06T10:00:00Z"}',
      'PATCH /api/checklist/3 {"done":true}',
      'PATCH /api/trips/7/layout {"days":[]}',
    ]);
  });
});

import { targetsUnsaved } from "@/lib/hooks/trip-data/mutation-hooks";
describe("targetsUnsaved", () => {
  it("flags edits/deletes of temp (negative) ids and layouts holding temp places", () => {
    expect(targetsUnsaved("updateExpense", { id: -3, amount: 1 })).toBe(true);
    expect(targetsUnsaved("deleteChecklist", -7)).toBe(true);
    expect(targetsUnsaved("updateDayItem", { id: 12, startTime: "10:00" })).toBe(false);
    expect(targetsUnsaved("layout", { days: [{ dayId: 1, items: [{ placeId: -4 }] }] })).toBe(true);
    expect(targetsUnsaved("layout", { days: [{ dayId: 1, items: [{ placeId: 4 }] }] })).toBe(false);
    expect(targetsUnsaved("createExpense", { amount: 1 })).toBe(false);
  });
});

import { resolveCreated } from "@/lib/hooks/trip-data/core";
describe("이어서 보낸 배치", () => {
  it("앞 요청이 만든 항목을 또 만들지 않음", async () => {
    const bodies: { days: { items: unknown[] }[] }[] = [];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ ok: true, created: bodies.length === 1 ? [{ tempId: -900, id: 55 }] : [] }), { status: 200 });
    }) as typeof fetch;
    const layout = { days: [{ dayId: 1, items: [{ id: 3, placeId: 1 }, { tempId: -900, placeId: 2 }] }] };
    await tripMutationFns.layout(7, layout);
    await tripMutationFns.layout(7, layout);
    expect(bodies[0].days[0].items[1]).toEqual({ tempId: -900, placeId: 2 });
    expect(bodies[1].days[0].items[1]).toEqual({ id: 55, placeId: 2 });
  });
  it("임시 장소는 빼고 보냄 (장소 만들 때 서버가 넣음)", () => {
    const out = resolveCreated({ days: [{ dayId: 1, items: [{ tempId: -2, placeId: -1 }, { id: 4, placeId: 9 }] }] }, new Map());
    expect(out.days[0].items).toEqual([{ id: 4, placeId: 9 }]);
  });
});

import { fetchTrip, refetchTripAfter, retryMutation, withOnceKey } from "@/lib/hooks/trip-data/core";
describe("안 닿는 서버", () => {
  const down = (async () => { throw new TypeError("Load failed"); }) as typeof fetch;
  it("서버에 안 닿은 저장은 버리지 않고, 서버가 거절한 것만 그만둠", async () => {
    globalThis.fetch = down;
    const err = await tripMutationFns.updateTripWallet(7, 1).catch((e: Error) => e);
    expect(retryMutation(50, err as Error)).toBe(true);
    globalThis.fetch = (async () => new Response("", { status: 502 })) as typeof fetch;
    const deploying = await tripMutationFns.updateTripWallet(7, 1).catch((e: Error) => e);
    expect(retryMutation(50, deploying as Error)).toBe(true);
    globalThis.fetch = (async () => new Response('{"error":"not_found"}', { status: 404 })) as typeof fetch;
    const gone = await tripMutationFns.updateTripWallet(7, 1).catch((e: Error) => e);
    expect(retryMutation(1, gone as Error)).toBe(false);
  });
  it("다시 보내도 같은 표를 달고, 본문엔 안 섞임", async () => {
    const seen: [string | undefined, string][] = [];
    globalThis.fetch = (async (_u: string, init: RequestInit) => {
      seen.push([(init.headers as Record<string, string>)["idempotency-key"], String(init.body)]);
      return new Response("{}");
    }) as typeof fetch;
    const vars = withOnceKey("createChecklist", { text: "우산" });
    expect(withOnceKey("createChecklist", vars)).toEqual(vars);
    expect(withOnceKey("updateChecklist", { id: 1 })).toEqual({ id: 1 });
    await tripMutationFns.createChecklist(7, vars);
    await tripMutationFns.createChecklist(7, JSON.parse(JSON.stringify(vars)));
    expect(!!seen[0][0]).toBe(true);
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[0][1]).toBe('{"text":"우산","tripId":7}');
  });
  it("안 보낸 저장이 남아 있으면 서버 값으로 안 덮고, 다 끝나면 다시 가져옴", async () => {
    const c = new QueryClient();
    c.setQueryData(["trip", 7], { title: "화면" });
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    globalThis.fetch = (async () => new Response('{"title":"서버"}')) as typeof fetch;
    const o = new MutationObserver(c, { mutationKey: ["trip-mut", "updateTripNotes", 7], mutationFn: () => gate, onSettled: () => refetchTripAfter(c, 7) });
    const done = o.mutate();
    expect((await fetchTrip(c, 7)).title).toBe("화면");
    let refetched = 0;
    c.getQueryCache().subscribe((e) => { if (e.type === "updated" && e.action.type === "invalidate") refetched++; });
    release();
    await done;
    await new Promise((r) => setTimeout(r, 5));
    expect(refetched).toBe(1);
    expect((await fetchTrip(c, 7)).title).toBe("서버");
  });
});
