import { describe, it } from "node:test";
import { expect } from "./expect";
import { citySpots, NEAR_TOWNS, SPOT_CITIES } from "@/lib/city-spots";
import { closureRange, LONG_SHUT, shutYearEnd, YEAR_END, yearEndIn, yearEndOf } from "@/lib/year-end";

import { detourOn, shutOn } from "@/lib/day-courses";

describe("연말연시에 쉬는 명소", () => {
  it("이름·좌표가 명소 모아보기와 같음", () => {
    const all = [...SPOT_CITIES, ...NEAR_TOWNS].flatMap(citySpots);
    expect(YEAR_END.filter((x) => !all.some((s) => s.ja === x.ja && s.name === x.name && s.lat === x.lat && s.lng === x.lng)).map((x) => x.name)).toEqual([]);
    expect(YEAR_END.every((x) => x.from < x.to)).toBe(true);
  });
  it("여행 날짜와 겹치는 것만, 확인한 해만", () => {
    expect(yearEndIn("오사카", ["2026-12-31"]).map((x) => x.name)).toEqual(["오사카성", "오사카 역사박물관", "니조성"]);
    expect(yearEndIn("오사카", ["2027-01-03"]).map((x) => x.name)).toEqual(["오사카 역사박물관"]);
    expect(yearEndIn("오사카", ["2027-12-31"])).toEqual([]);
    expect(yearEndIn(null, ["2026-12-31"])).toEqual([]);
  });
  it("담아 둔 장소는 이름이나 자리로, 일부만 쉬는 곳은 휴무로 안 침", () => {
    const castle = yearEndOf({ name: "Osaka Castle", lat: 34.6874, lng: 135.5262 }, "2026-12-30");
    expect(castle?.part).toBe("천수각");
    expect(closureRange(castle!)).toBe("12/28–1/1");
    expect(yearEndOf({ name: "니조성", lat: null, lng: null }, "2027-01-01")).toBe(null);
    expect(shutYearEnd("大阪城", "2026-12-30")).toBe(false);
    expect(shutYearEnd("二条城", "2026-12-30")).toBe(true);
  });
  it("점검으로 길게 쉬는 곳·운휴 구간은 그 날짜에만", () => {
    const names = new Set([...SPOT_CITIES, ...NEAR_TOWNS].flatMap(citySpots).map((s) => s.ja));
    expect(LONG_SHUT.filter((x) => !names.has(x.ja))).toEqual([]);
    expect(shutOn("고베 당일치기", "2027-02-01")).toEqual(["누노비키 허브원"]);
    expect(shutOn("고베 당일치기", "2027-02-13")).toEqual([]);
    expect(!!detourOn("하코네", "2027-01-12")).toBe(true);
    expect(detourOn("하코네", "2027-01-11")).toBeNull();
  });
});
