import { describe, it } from "node:test";
import { expect } from "./expect";
import { dayMoves, defaultDateMode, overlapDays } from "@/lib/trip-dates";

const old = { start: "2027-03-05", count: 30 };

describe("여행 날짜 바꾸기", () => {
  it("하루 일찍 출발 — 정해 둔 날은 그 날짜 그대로, 앞에 하루가 늘어남", () => {
    const next = { start: "2027-03-04", count: 31 };
    expect(defaultDateMode(old, next)).toBe("keep");
    expect(dayMoves(old, next, "keep")).toEqual({ by: -1, dropped: [] }); // Day 0 → 1
    expect(dayMoves(old, next, "shift")).toEqual({ by: 0, dropped: [] });
  });
  it("이틀 늦게 출발 — 앞의 이틀이 없어짐 (순서대로면 뒤의 이틀)", () => {
    const next = { start: "2027-03-07", count: 28 };
    expect(dayMoves(old, next, "keep")).toEqual({ by: 2, dropped: [0, 1] });
    expect(dayMoves(old, next, "shift")).toEqual({ by: 0, dropped: [28, 29] });
  });
  it("통째로 옮기면 순서대로, 겹치는 날이 없으면 keep 이어도 순서대로", () => {
    expect(defaultDateMode(old, { start: "2027-03-12", count: 30 })).toBe("shift");
    const far = { start: "2027-05-01", count: 20 };
    expect(overlapDays(old, far)).toBe(0);
    expect(defaultDateMode(old, far)).toBe("shift");
    expect(dayMoves(old, far, "keep")).toEqual(dayMoves(old, far, "shift"));
  });
  it("종료일만 늘리면 아무것도 안 옮김", () => {
    expect(dayMoves(old, { start: "2027-03-05", count: 33 }, "keep")).toEqual({ by: 0, dropped: [] });
  });
});
