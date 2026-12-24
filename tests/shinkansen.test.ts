import { describe, it } from "node:test";
import { expect } from "./expect";
import { newYearTips } from "@/lib/new-year";
import { bigBagTip, nozomiReserved, shinkansenTip } from "@/lib/shinkansen";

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
  it("큰 짐 안내는 도카이도·산요·규슈 신칸센 예약에만", () => {
    const tip = (title: string, notes: string | null = null, kind = "transport") => !!bigBagTip({ kind, title, location: null, notes });
    expect(["신칸센 도쿄 → 교토", "のぞみ 215号", "노조미 32호 신오사카 → 하카타"].map((t) => tip(t))).toEqual([true, true, true]);
    expect(["특급 하루카 24호 텐노지 → 교토", "신칸센 도쿄 → 센다이", "はやぶさ 11号 新幹線", "사쿠라 정식 버스", "신칸센 가가야키 503", "하야부사 신칸센", "신칸센 도쿄 → 도야마", "신칸센 도쿄 → 에치고유자와"].filter((t) => tip(t))).toEqual([]);
    expect(tip("신칸센 도쿄 → 교토", "짐칸 자리 예약함")).toBe(false);
    expect(tip("신칸센 박물관", null, "activity")).toBe(false);
  });
});
