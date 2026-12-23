import { describe, it } from "node:test";
import { expect } from "./expect";
import { COURSES, courseFor } from "@/lib/day-courses";

describe("당일치기 코스", () => {
  it("코스에 적은 곳은 모두 있는 곳, 시각은 차례대로", () => {
    for (const c of COURSES) {
      // 이름으로도, 동네 하나만 적어도 그 코스
      for (const t of c.towns) expect([t, courseFor(`${t} 쪽`)?.name]).toEqual([t, c.name]);
      const got = courseFor(`${c.name} 당일치기`);
      expect([c.name, got?.name]).toEqual([c.name, c.name]);
      expect([c.name, got!.stops.length]).toEqual([c.name, c.stops.length]);
      expect(got!.stops.map((s) => s.start)).toEqual([...got!.stops.map((s) => s.start)].sort());
    }
  });
  it("코스가 없는 이름이면 null", () => {
    expect(courseFor("쉬는 날")).toBe(null);
    expect(courseFor("고엔지 쪽")).toBe(null);
    expect(courseFor("우에노 쪽")?.stops.map((x) => x.spot.name)).toEqual(["도쿄 국립박물관", "우에노 공원", "야나카 긴자"]);
    expect(courseFor(null)).toBe(null);
  });
});
