import { describe, it } from "node:test";
import { airportRush, closedMark, eveNight, newYearDays, newYearTips, shrinesFor, toggleClosedDate } from "@/lib/new-year";
import { expect } from "./expect";

const DAYS = ["2026-12-28", "2026-12-29", "2026-12-31", "2027-01-01", "2027-01-03", "2027-01-04"];
const body = (days: string[], city: string | null, key: string) => newYearTips(days, city).find((t) => t.key === key)?.body ?? "";

describe("new year in Japan", () => {
  it("only counts 12/29–1/3 on Japan trips", () => {
    expect(newYearDays("Asia/Tokyo", DAYS)).toEqual(DAYS.slice(1, 5));
    expect(newYearDays("Asia/Taipei", DAYS)).toEqual([]);
    expect(newYearTips([], "오사카")).toEqual([]);
  });
  it("names the night trains only for the year that was checked", () => {
    expect(body(["2026-12-31"], "오사카", "train").includes("오사카 메트로")).toBe(true);
    expect(body(["2026-12-31"], "도쿄", "train").includes("야마노테선")).toBe(true);
    expect(body(["2027-12-31"], "오사카", "train").includes("오사카 메트로")).toBe(false);
    expect(body(["2026-12-31"], null, "train").includes("해마다 달라")).toBe(true);
  });
  it("suggests first-visit shrines only when the trip has 1/1–3", () => {
    expect(shrinesFor(["2026-12-31", "2027-01-01"], "오사카").length).toBe(3);
    expect(shrinesFor(["2026-12-30", "2026-12-31"], "오사카")).toEqual([]);
    expect(shrinesFor(["2027-01-01"], "가고시마")).toEqual([]);
  });
  it("marks a closed day in the notes and takes only its own mark back", () => {
    const one = toggleClosedDate("현금만\n휴무: 화", "2027-01-01");
    expect(one).toBe("현금만\n휴무: 화\n휴무: 1/1");
    const two = toggleClosedDate(one, "2026-12-31");
    expect(two).toBe("현금만\n휴무: 화\n휴무: 1/1, 12/31");
    expect(closedMark(two, "2026-12-31")).toEqual({ closed: true, own: true });
    expect(closedMark(two, "2027-01-05")).toEqual({ closed: true, own: false }); // 화요일
    expect(closedMark(two, "2027-01-02").closed).toBe(false);
    expect(toggleClosedDate(toggleClosedDate(two, "2026-12-31"), "2027-01-01")).toBe("현금만\n휴무: 화");
    expect(toggleClosedDate(toggleClosedDate(null, "2027-01-02"), "2027-01-02")).toBe("");
  });
});

describe("eveNight", () => {
  it("12/31에만 — 확인한 해·도시는 노선까지, 모르면 막차 확인", () => {
    expect(eveNight("2026-12-30", "오사카")).toBe(null);
    expect(eveNight("2026-12-31", "오사카")!.includes("난카이")).toBe(true);
    expect(eveNight("2026-12-31", "삿포로")!.includes("막차")).toBe(true);
    expect(eveNight("2027-12-31", "오사카")!.includes("막차")).toBe(true);
  });
});

describe("airportRush", () => {
  it("연말연시에 나가는 날만", () => {
    expect(airportRush("2027-01-03")!.includes("휴일 시간표")).toBe(true);
    expect(airportRush("2026-12-26")!.includes("휴일 시간표")).toBe(false);
    expect(airportRush("2027-01-06")).toBe(null);
  });
});
