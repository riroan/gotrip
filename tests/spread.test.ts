import { describe, it } from "node:test";
import { expect } from "./expect";
import { spreadPlaces } from "@/lib/spread";

// 위도 0.009 ≈ 1km
const p = (id: number, km: number | null) => ({ id, lat: km == null ? null : 34 + km * 0.009, lng: km == null ? null : 135 });
const day = (n: number, places: ReturnType<typeof p>[] = [], skip = false) => ({ iso: `2026-12-${String(n).padStart(2, "0")}`, places, skip });
const ids = (r: ReturnType<typeof spreadPlaces<ReturnType<typeof p>>>) => [...r.plan].map(([i, ps]) => [i, ps.map((x) => x.id).sort()]);

describe("spreadPlaces", () => {
  it("가까운 곳끼리 묶어 이른 빈 날부터", () => {
    const r = spreadPlaces([p(1, 0), p(2, 20), p(3, 1), p(4, 21)], [day(1), day(2), day(3)]);
    expect(ids(r)).toEqual([[0, [1, 3]], [1, [2, 4]]]);
    expect(r.left).toEqual([]);
  });
  it("이미 잡힌 곳 옆이면 그날에, 꽉 찬 날·건너뛸 날은 빼고", () => {
    const full = [p(91, 0), p(92, 0), p(93, 0)];
    const r = spreadPlaces([p(1, 0.5)], [day(1, [p(90, 0)], true), day(2, full), day(3), day(4, [p(94, 0)])]);
    expect(ids(r)).toEqual([[3, [1]]]);
  });
  it("하루 최대 개수를 넘으면 다음 날로", () => {
    const r = spreadPlaces([1, 2, 3, 4].map((i) => p(i, i * 0.1)), [day(1), day(2)]);
    expect([...r.plan.values()].map((x) => x.length)).toEqual([3, 1]);
  });
  it("그날 쉬는 곳은 다른 날로, 날씨가 더 좋은 날 먼저", () => {
    const r = spreadPlaces([p(1, 0), p(2, 0.5)], [day(1), day(2), day(3)], {
      fits: (x, iso) => !(x.id === 2 && iso.endsWith("-01")),
      score: (_x, iso) => (iso.endsWith("-03") ? 1 : 0),
    });
    expect(ids(r)).toEqual([[2, [1, 2]]]);
  });
  it("예약한 날은 그날로, 위치를 모르거나 빈 날이 없으면 남김", () => {
    const r = spreadPlaces([p(1, 0), p(2, null), p(3, 30)], [day(1, [p(90, 50)])], { fixed: (x) => (x.id === 1 ? 0 : null) });
    expect(ids(r)).toEqual([[0, [1]]]);
    expect(r.left.map((x) => x.id)).toEqual([2, 3]);
  });
});
