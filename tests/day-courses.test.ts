import { describe, it } from "node:test";
import { expect } from "./expect";
import { COURSES, courseFor, freshCourses, shutOn, walksIn } from "@/lib/day-courses";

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
  it("동네 이름 칩은 누르면 코스가 나오는 것만", () => {
    expect(walksIn("도쿄").includes("우에노")).toBe(true);
    expect(walksIn("삿포로")).toEqual([]);
    for (const w of [...walksIn("도쿄"), ...walksIn("오사카"), ...walksIn("교토")]) expect([w, !!courseFor(`${w} 쪽`)]).toEqual([w, true]);
  });
  it("그날 쉬는 곳", () => {
    expect(shutOn("우에노 쪽", "2027-05-17")).toEqual(["도쿄 국립박물관"]); // 월
    expect(shutOn("우에노 쪽", "2027-05-18")).toEqual([]);
    expect(shutOn("쉬는 날", "2027-05-17")).toEqual([]);
  });
  it("빈 날에 권하기 — 간 곳이 있는 코스·다른 날에 적은 코스는 빼고, 동네 먼저", () => {
    const senso = { name: "센소지", lat: 35.7148, lng: 139.7967 };
    const got = freshCourses("도쿄", ["하코네", "가와고에"], [senso as never], ["우에노 쪽", null]).map((x) => x.title);
    expect(got.includes("아사쿠사 쪽")).toBe(false);
    expect(got.includes("우에노 쪽")).toBe(false);
    expect(got[0]).toBe("하라주쿠 쪽");
    expect(got.slice(-2)).toEqual(["하코네 당일치기", "가와고에 당일치기"]);
    expect(freshCourses(null, [], [], [])).toEqual([]);
  });
});
