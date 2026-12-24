import { describe, it } from "node:test";
import { expect } from "./expect";
import { dayTripsFrom, keepFree, themePark, titleIdeas, tripHint } from "@/lib/day-title";
import { pushDays, pushTitles } from "@/lib/day-plan";

describe("하루 이름", () => {
  it("쉬는 날·당일치기는 추천에서 빼 둠", () => {
    expect(keepFree("쉬는 날")).toBe(true);
    expect(keepFree("하코네 당일치기")).toBe(true);
    expect(keepFree("아사쿠사 쪽")).toBe(false);
    expect(keepFree(null)).toBe(false);
    expect(["USJ", "디즈니랜드", "디즈니 스토어·긴자"].map(keepFree)).toEqual([true, true, false]);
  });
  it("묵는 도시, 없으면 여행 이름의 도시로 당일치기 추천", () => {
    expect(dayTripsFrom("오사카")[0].name).toBe("교토");
    expect(dayTripsFrom(null, "도쿄 한 달 살기", "Asia/Tokyo")[0].name).toBe("가마쿠라·에노시마");
    expect(dayTripsFrom(null, "도쿄 스타일 방콕", "Asia/Bangkok")).toEqual([]);
    expect(titleIdeas([])[0]).toBe("쉬는 날");
  });
  it("적은 이름에서 가는 법 찾기", () => {
    const t = dayTripsFrom("도쿄");
    expect(tripHint("에노시마 산책", t)?.startsWith("도쿄역")).toBe(true);
    expect(tripHint("후지산 보러", t)?.startsWith("신주쿠")).toBe(true);
    expect(tripHint("", t)).toBe(null);
    expect(tripHint("쉬는 날", t)).toBe(null);
  });
  it("미루면 이름도 따라가고, 이름만 있는 날은 빈 날이 아님", () => {
    const days = [
      { items: [1], title: "A" },
      { items: [], title: "쉬는 날" },
      { items: [] as number[], title: null },
      { items: [2], title: "D" },
    ];
    expect([...pushDays(days, 0).entries()].sort((a, b) => a[0] - b[0])).toEqual([[0, []], [1, [1]], [2, []]]);
    expect([...pushTitles(days, 0).entries()].sort((a, b) => a[0] - b[0])).toEqual([[0, null], [1, "A"], [2, "쉬는 날"]]);
    expect(pushTitles(days, 2).size).toBe(0);
  });
  it("마지막 날에 합쳐지면 두 이름 다", () => {
    expect([...pushTitles([{ items: [1], title: "A" }, { items: [2], title: "B" }], 0).entries()].sort((a, b) => a[0] - b[0])).toEqual([[0, null], [1, "A · B"]]);
  });
});
import { escapeIcs } from "@/lib/ics";
import { shortTitle } from "@/lib/day-title";
import { searchTrip } from "@/lib/trip-search";
it("달력 칸 짧은 이름", () => {
  expect(["하코네 당일치기", "쉬는 날", "가마쿠라·에노시마 당일치기", "우에노 쪽", "이동하는 날"].map(shortTitle)).toEqual(["하코네", "쉬는 날", "가마쿠라", "우에노", "이동"]);
});
it("하루 이름도 찾기에", () => {
  const trip = { places: [], bookings: [], checklists: [], expenses: [], notes: null, days: [{ id: 1, date: "2027-03-05T00:00:00.000Z", title: null, items: [] }, { id: 2, date: "2027-03-06T00:00:00.000Z", title: "하코네 당일치기", items: [] }] } as never;
  expect(searchTrip(trip, "하코네").days.map((d) => d.idx)).toEqual([1]);
});
it("ICS 의 ; 도 이스케이프", () => {
  expect(escapeIcs("a;b,c")).toBe("a\\;b\\,c");
});
import { paidSteps, prepTimeline, stepDate } from "@/lib/pretrip-timeline";
import { bookingsToIcs } from "@/lib/ics";
it("준비 날짜는 출발일에서 거꾸로, 캘린더엔 종일 일정", () => {
  const steps = prepTimeline("Asia/Tokyo", 30, 72, [], [], [3, 4]);
  const visa = steps.find((s) => s.step.text.includes("Visit Japan"))!;
  expect(stepDate("2027-03-05T00:00:00.000Z", visa.step)).toBe("2027-02-19");
  expect(steps.some((s) => s.step.text.includes("처방"))).toBe(true);
  expect(prepTimeline("Asia/Tokyo", 4, 72, []).some((s) => s.step.text.includes("집 비울"))).toBe(false);
  const ics = bookingsToIcs("t", [], new Date("2026-12-23T00:00:00Z"), [{ id: 1, uid: "prep", title: "짐 싸기", date: "2027-03-04", label: "" }]);
  expect(ics.includes("UID:gotrip-prep-1@gotrip")).toBe(true);
  expect(ics.includes("SUMMARY:⏰ 짐 싸기\r\n")).toBe(true);
});

it("출발 전에 적은 경비는 끝낸 준비로", () => {
  const paid = paidSteps(
    [
      { memo: "항공권", category: "etc", spentOn: "2026-12-23T00:00:00.000Z" },
      { memo: "먼슬리맨션 보증금", category: "stay", spentOn: "2026-12-24T00:00:00.000Z" },
      { memo: "여행자 보험", category: "etc", spentOn: "2027-03-06T00:00:00.000Z" }, // 여행 중 — 아님
    ],
    "2027-03-05T00:00:00.000Z",
  );
  const done = prepTimeline("Asia/Tokyo", 30, 72, paid, [], [3, 4]).filter((s) => s.status === "done").map((s) => s.step.text);
  expect(done).toEqual(["항공권 예약", "숙소 예약"]);
});

it("놀이공원 이름이 든 호텔·매장은 놀이공원이 아님", () => {
  expect(["유니버설 스튜디오 재팬", "도쿄 디즈니랜드", "더 파크 프런트 호텔 앳 유니버설 스튜디오 재팬", "디즈니 플래그십 도쿄"].map(themePark)).toEqual([true, true, false, false]);
});

it("하루 이름에 호텔이 같이 적혀도 놀이공원 날 / 사카이스지는 사카이가 아님", () => {
  expect(["USJ 갔다가 호텔", "유니버설 스튜디오 · 호텔 체크인"].map(keepFree)).toEqual([true, true]);
  const osaka = dayTripsFrom("오사카", "오사카 한 달", "Asia/Tokyo");
  expect(tripHint("사카이스지 산책", osaka)).toBe(null);
  expect(["사카이 산책", "아리마 당일치기"].map((t) => tripHint(t, osaka) != null)).toEqual([true, true]);
});
