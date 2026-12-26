import { describe, it } from "node:test";
import { airportRush, closedMark, eveNight, newYearDays, newYearTips, stockUp, openSpots, shrinesFor, toggleClosedDate } from "@/lib/new-year";
import { openHours } from "@/lib/weekday-notes";
import { shutLabel, shutOn } from "@/lib/year-end";
import { expect } from "./expect";

const DAYS = ["2026-12-28", "2026-12-29", "2026-12-31", "2027-01-01", "2027-01-03", "2027-01-04"];
const body = (days: string[], city: string | null, key: string) => newYearTips(days, city).find((t) => t.key === key)?.body ?? "";

describe("new year in Japan", () => {
  it("only counts 12/29–1/3 on Japan trips", () => {
    expect(newYearDays("Asia/Tokyo", DAYS)).toEqual(DAYS.slice(1, 5));
    expect(newYearDays("Asia/Taipei", DAYS)).toEqual([]);
    expect(newYearTips([], "오사카")).toEqual([]);
    // 지난 날의 조언은 빠지고, 라이프가 쉬는 1/3까지는 장보기를 알려 줌
    const titles = (days: string[]) => newYearTips(days, "오사카").map((t) => t.title);
    expect(titles(["2026-12-30", "2026-12-31", "2027-01-01"]).includes("장보기는 12/31 20시 전에")).toBe(true);
    expect(/12\/|루쿠아/.test(body(["2027-01-03"], "오사카", "shop"))).toBe(false);
    expect(titles(["2027-01-01", "2027-01-02"]).some((t) => t.includes("12/30"))).toBe(false);
    expect(titles(["2027-01-03"]).includes("장보기 — 슈퍼가 쉬는 날")).toBe(true);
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

describe("shutOn", () => {
  const at = (name: string, notes: string | null = null, lat = 0, lng = 0) => ({ name, alias: null, lat, lng, notes });
  it("메모에 없어도 발표된 연말연시 휴관이면 닫힌 날", () => {
    expect(shutOn(at("히메지성", null, 34.8394, 134.6939), "2026-12-29")).toBe(true);
    expect(shutLabel(at("히메지성"), "2026-12-29")).toBe("연말연시 휴관 12/29–12/30");
    expect(shutOn(at("히메지성"), "2026-12-31")).toBe(false);
    // 공원은 열려 있음 — 천수각만
    expect([shutOn(at("오사카성 공원", null, 34.6873, 135.5262), "2026-12-30"), shutOn(at("오사카성 천수각", null, 34.6873, 135.5262), "2026-12-30")]).toEqual([false, true]);
    expect(["大阪城天守閣", "Osaka Castle Main Tower"].map((n) => shutOn(at(n, null, 34.6873, 135.5259), "2026-12-30"))).toEqual([true, true]);
    expect(shutLabel(at("가게", "수요일 휴무"), "2026-12-30")).toBe("이 날은 휴무");
  });
});

describe("1/1에도 여는 곳", () => {
  it("2027-01-01 에 오사카에 있을 때만, 메모가 평소 영업시간·휴무로 읽히지 않음", () => {
    const list = openSpots(["2026-12-31", "2027-01-01"], "오사카");
    expect(list.length > 0).toBe(true);
    expect(list.filter((x) => openHours(x.note).length > 0 || shutOn({ ...x, notes: x.note }, "2027-01-01")).map((x) => x.name)).toEqual([]);
    expect([openSpots(["2027-01-02"], "오사카"), openSpots(["2028-01-01"], "오사카"), openSpots(["2027-01-01"], null)]).toEqual([[], [], []]);
  });
});

it("장보기 한 줄은 12/30·31, 새해까지 있을 때만", () => {
  const days = ["2026-12-30", "2026-12-31", "2027-01-01"];
  expect(stockUp("2026-12-29", days, "오사카")).toBeNull();
  expect(stockUp("2026-12-31", ["2026-12-31"], "오사카")).toBeNull();
  expect(stockUp("2026-12-30", days, "오사카")).toBe("장보기는 내일 20시 전에 — 라이프는 1/1–3에 쉬어");
  expect(stockUp("2026-12-31", days, "오사카", 21)).toBe("라이프는 문 닫았어 — 1/4 10시에 다시 열어. 그동안은 편의점");
  expect(stockUp("2026-12-31", days, "교토")).toBe("장보기는 오늘 일찍 — 1/1은 문 닫는 슈퍼가 많아");
});
