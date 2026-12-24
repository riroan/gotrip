import { describe, it } from "node:test";
import { expect } from "./expect";
import { newYearTips } from "@/lib/new-year";
import { nozomiReserved, shinkansenTip } from "@/lib/shinkansen";

describe("신칸센", () => {
  it("노조미 자유석 없는 기간 — 양 끝 날 포함", () => {
    expect(["2026-12-24", "2026-12-25", "2027-01-05", "2027-01-06", "2027-01-09", "2027-03-22", "2027-03-23"].map(nozomiReserved)).toEqual([false, true, true, false, true, true, false]);
    expect(shinkansenTip("2026-12-28").includes("자유석이 없어")).toBe(true);
    expect(shinkansenTip("2027-02-01").includes("당일 OK")).toBe(true);
  });
  it("연말연시 카드에도, 확인한 해만", () => {
    expect(newYearTips(["2026-12-31", "2027-01-01"], "교토")[0].body.includes("노조미")).toBe(true);
    expect(newYearTips(["2027-12-31"], "교토")[0].body.includes("노조미")).toBe(false);
  });
});
