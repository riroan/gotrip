import { describe, it } from "node:test";
import { expect } from "./expect";
import { closedDays, closedOn, toggleClosedDay } from "@/lib/weekday-notes";
import { prepTimeline } from "@/lib/pretrip-timeline";

const days = Array.from({ length: 30 }, (_, i) => new Date(Date.parse("2026-12-05T00:00:00Z") + i * 86_400_000).toISOString().slice(0, 10));
const shut = (note: string) => days.filter((d) => closedOn(note, d)).map((d) => d.slice(5));

describe("날짜로 적은 휴무", () => {
  it("한국어 날짜의 '월'·'일' 을 요일로 읽지 않음", () => {
    for (const n of ["12월 31일~1월 3일 휴무", "휴무: 12월 31일 ~ 1월 3일", "12월31일(목)~1월3일(일) 휴무", "12月31日～1月3日 休業日"])
      expect([n, shut(n)]).toEqual([n, ["12-31", "01-01", "01-02", "01-03"]]);
    for (const n of ["1월 1일 휴무", "연중무휴 (1월 1일 휴무)", "元日休業日", "元日 定休日", "1월 1일만 휴무"]) expect([n, shut(n)]).toEqual([n, ["01-01"]]);
    expect(shut("1월 1일·2일 휴무")).toEqual(["01-01", "01-02"]);
    expect(closedDays("매월 1일 휴무")).toEqual([]);
  });
  it("요일 휴무는 그대로 읽음", () => {
    expect(closedDays("월·일 휴무")).toEqual([0, 1]);
    expect(closedDays("第1日曜 定休日")).toEqual([0]);
    expect(closedDays("매주 화요일, 1월 1일 휴무")).toEqual([2]);
    expect(closedDays("휴무: 월, 화")).toEqual([1, 2]);
    expect(closedOn(toggleClosedDay("1월 1일 휴무", 2), "2027-01-01")).toBe(true);
  });
});

it("짐의 '여권' 을 챙겼다고 만료일 확인이 끝난 게 아님, 살 것도 준비로 안 셈", () => {
  const status = (list: { text: string; done: boolean; category?: string }[], w: string) =>
    prepTimeline("Asia/Tokyo", 30, 75, list).find((s) => s.step.text.includes(w))?.status;
  expect(status([{ text: "여권", done: true }], "여권 만료일")).toBe("now");
  expect(status([{ text: "여권 만료일 확인 — 얼마 안 남았으면 재발급부터", done: true }], "여권 만료일")).toBe("done");
  expect(status([{ text: "유심", done: true, category: "buy" }], "eSIM")).toBe("later");
});
