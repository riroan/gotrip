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
