import { describe, it } from "node:test";
import { expect } from "./expect";
import { lodgingTax } from "@/lib/lodging-tax";

describe("숙박세", () => {
  it("도시마다 1박 요금 구간으로, 모르는 도시는 말하지 않음", () => {
    const at = (city: string | null, yen: number) => lodgingTax(city, yen, "2026-12-05");
    expect([4999, 5000, 14999, 15000, 20000].map((y) => at("오사카", y))).toEqual([0, 200, 200, 400, 500]);
    expect([5999, 6000, 20000].map((y) => at("교토", y))).toEqual([200, 400, 1000]);
    expect([9999, 10000, 15000].map((y) => at("도쿄", y))).toEqual([0, 100, 200]);
    expect([at("삿포로", 8000), at("후쿠오카", 8000), at("나고야", 8000), at(null, 8000)]).toEqual([300, 200, null, null]);
  });
  it("도쿄는 2027년 4월부터 3%", () => {
    expect([12999, 13000, 20000].map((y) => lodgingTax("도쿄", y, "2027-04-01"))).toEqual([0, 300, 600]);
  });
});
