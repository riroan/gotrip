import { describe, it } from "node:test";
import { expect } from "./expect";
import { spreadPlaces } from "@/lib/spread";
import { areasIn, busyAreas } from "@/lib/areas";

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
  it("골고루 — 빈 날 사이에 띄엄띄엄, 이미 있는 날에서도 떨어지게", () => {
    const far = [p(1, 0), p(2, 20), p(3, 40)];
    const days = Array.from({ length: 12 }, (_, i) => day(i + 1));
    expect(ids(spreadPlaces(far, days))).toEqual([[0, [1]], [1, [2]], [2, [3]]]);
    expect(ids(spreadPlaces(far, days, { even: true }))).toEqual([[0, [1]], [4, [2]], [8, [3]]]);
    days[0] = day(1, [p(90, 80)]);
    expect(ids(spreadPlaces(far, days, { even: true }))).toEqual([[3, [1]], [6, [2]], [9, [3]]]);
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

describe("하루 이름의 동네", () => {
  const at = (id: number, lat: number, lng: number) => ({ id, lat, lng });
  it("이름 읽기 — 긴 이름·다른 표기, 낱말 중간은 아님", () => {
    const names = (t: string) => areasIn(t).map((a) => a.name);
    expect(names("아사쿠사 쪽")).toEqual(["아사쿠사"]);
    expect(names("야나카 긴자 산책")).toEqual(["야나카"]);
    expect(names("시부야·하라주쿠").sort()).toEqual(["시부야", "하라주쿠"]);
    expect(names("츠키지 아침")).toEqual(["쓰키지"]);
    expect(names("쉬는 날")).toEqual([]);
    expect(names("다른나라 이야기")).toEqual([]);
  });
  it("적은 동네의 곳은 그날로, 다른 곳은 그날에 안 넣음", () => {
    const senso = at(1, 35.7148, 139.7967);
    const shibuya = at(2, 35.6585, 139.7022);
    const meiji = at(3, 35.6764, 139.6993);
    const r = spreadPlaces([shibuya, meiji, senso], [
      { iso: "2027-03-09", places: [], areas: [] },
      { iso: "2027-03-10", places: [], areas: areasIn("아사쿠사 쪽") },
    ]);
    expect([...r.plan].map(([i, ps]) => [i, ps.map((p) => p.id).sort()])).toEqual([[0, [2, 3]], [1, [1]]]);
  });
  it("당일치기 날은 비워 두되 거기 있는 곳은 넣음", () => {
    const hakone = at(1, 35.2045, 139.0252);
    const ueno = at(2, 35.7148, 139.7745);
    const r = spreadPlaces([hakone, ueno], [{ iso: "2027-03-08", places: [], skip: true, areas: areasIn("하코네 당일치기") }]);
    expect([...r.plan].map(([i, ps]) => [i, ps.map((p) => p.id)])).toEqual([[0, [1]]]);
    expect(r.left.map((p) => p.id)).toEqual([2]);
  });
  it("모아 둔 곳이 많은 동네 순", () => {
    expect(busyAreas([at(1, 35.7148, 139.7745), at(2, 35.7188, 139.7765), at(3, 35.6585, 139.7022)]).map((a) => a.name)).toEqual(["우에노", "시부야"]);
  });
});

it("빈 날이 모자라면 자리 남은 날에 — 덜 찬 날부터, 너무 멀면 남김", () => {
  const at = (id: number, lat: number, lng: number) => ({ id, lat, lng });
  const [namba, tennoji, bay, expo, himeji] = [at(1, 34.6658, 135.501), at(2, 34.6459, 135.5139), at(3, 34.6545, 135.429), at(4, 34.8094, 135.5324), at(5, 34.8394, 134.6939)];
  const day = (iso: string, places: typeof namba[] = []) => ({ iso, places });
  const r = spreadPlaces([tennoji, bay, expo, himeji], [day("2026-12-27"), day("2026-12-29", [namba]), day("2026-12-30", [namba, namba])], { max: 2 });
  expect([...r.plan].map(([i, ps]) => [i, ps.map((p) => p.id).sort()])).toEqual([[0, [2, 4]], [1, [3]]]);
  expect(r.left.map((p) => p.id)).toEqual([5]);
});
