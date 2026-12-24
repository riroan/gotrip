import { describe, it } from "node:test";
import { expect } from "./expect";
import { notYet } from "@/lib/not-yet";

const place = (id: number, name: string, category = "sight") => ({ id, name, alias: null, category }) as never;
const day = (...items: [number, boolean][]) => ({ items: items.map(([placeId, v], i) => ({ id: placeId * 100 + i, placeId, visitedAt: v ? "x" : null })) }) as never;
const places = [place(1, "간 곳"), place(2, "못 간 곳"), place(3, "나중에 갈 곳"), place(4, "날짜 미정"), place(5, "코인란도리", "etc"), place(6, "숙소", "stay")];
const ids = (l: { id: number }[]) => l.map((p) => p.id);
const days = (first: never) => [first, ...Array.from({ length: 28 }, () => day()), day([3, false])] as never[];

describe("notYet", () => {
  it("귀국 열흘 전부터 지난 날에 못 간 곳 + 날짜 안 정한 곳", () => {
    const trip = { places, days: days(day([1, true], [2, false], [5, false], [6, false])) } as never;
    const r = notYet(trip, 20);
    // 볼일·숙소는 안 셈
    expect([ids(r.missed), ids(r.saved)]).toEqual([[2], [4]]);
    // 체크를 거의 안 하는 사람 — 다 못 간 것처럼 보이지 않게
    const lazy = { places, days: days(day([1, false], [2, false])) } as never;
    expect(ids(notYet(lazy, 20).missed)).toEqual([]);
    const t2 = { places, days: days(day([1, true], [2, false])) } as never;
    expect(ids(notYet(t2, 20).missed)).toEqual([2]);
    expect(ids(notYet(t2, 10).missed)).toEqual([]); // 아직 멀었음
    expect(ids(notYet(t2, 28).saved)).toEqual([]); // 내일 떠남 — 넣을 날이 없음
  });
});
