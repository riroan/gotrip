import { describe, it } from "node:test";
import { expect } from "./expect";
import { fillStartTimes, pushDays, scheduleClash, travelMinutes } from "@/lib/day-plan";

const t = (id: number, startTime: string | null = null, durationMin: number | null = null) => ({ id, startTime, durationMin });
const no = () => null;

describe("fillStartTimes", () => {
  it("chains from the first start with duration and travel", () => {
    expect([...fillStartTimes([t(1, null, 90), t(2), t(3)], (i) => (i === 1 ? 10 : 30))]).toEqual([
      [1, "10:00"], [2, "11:40"], [3, "13:10"],
    ]);
  });
  it("keeps set times and leaves an item that does not fit before the next one", () => {
    const m = fillStartTimes([t(1, "10:00", 60), t(2), t(3, "11:30"), t(4)], no);
    expect([...m.keys()]).toEqual([4]);
  });
  it("starts earlier when a fixed time follows", () => {
    expect(fillStartTimes([t(1), t(2), t(3, "11:00")], no).get(1)).toBe("08:30");
  });
  it("stops at midnight", () => {
    expect(fillStartTimes([t(1, "22:30", 120), t(2)], no).size).toBe(0);
  });
});

describe("scheduleClash", () => {
  it("reports overlap, tight transfer, and nothing when there is room", () => {
    expect(scheduleClash([t(1, "10:00", 150), t(2, "12:00")], 1, 10)).toEqual({ kind: "overlap", end: "12:30", minutes: 30 });
    expect(scheduleClash([t(1, "10:00", 110), t(2, "12:00")], 1, 25)).toEqual({ kind: "tight", end: "11:50", minutes: 10 });
    expect(scheduleClash([t(1, "10:00", 90), t(2, "12:00")], 1, 25)).toBe(null);
    expect(scheduleClash([t(1, "10:00"), t(2, "10:30")], 1, 25)).toBe(null);
  });
});

describe("pushDays", () => {
  const d = (...items: string[]) => ({ items });
  it("shifts up to the first empty day only", () => {
    const m = pushDays([d("a"), d("b"), d(), d("c")], 0);
    expect([...m.entries()].sort((x, y) => x[0] - y[0])).toEqual([[0, []], [1, ["a"]], [2, ["b"]]]);
  });
  it("merges into the last day when nothing is empty", () => {
    expect(pushDays([d("a"), d("b"), d("c")], 1).get(2)).toEqual(["b", "c"]);
  });
  it("does nothing on the last day or an empty day", () => {
    expect(pushDays([d("a"), d("b")], 1).size).toBe(0);
    expect(pushDays([d(), d("b")], 0).size).toBe(0);
  });
});

describe("travelMinutes", () => {
  it("walks short hops and rides long ones", () => {
    expect(travelMinutes(0.4)).toBe(6);
    expect(travelMinutes(10)).toBe(40);
    expect(travelMinutes(null)).toBe(null);
  });
});
