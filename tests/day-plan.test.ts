import { describe, it } from "node:test";
import { expect } from "./expect";
import { departAt, fillStartTimes, pushDays, scheduleClash, travelMinutes, delayRest, freeGap, gapLabel, lateBy, leaveHint, minutesLabel } from "@/lib/day-plan";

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
  it("다음에 정해 둔 곳까지 가는 시간이 모자라면 비워 둠", () => {
    expect(fillStartTimes([t(1, "10:00", 60), t(2, null, 60), t(3, "12:20")], () => 20).size).toBe(0);
    expect(fillStartTimes([t(1, "10:00", 60), t(2, null, 60), t(3, "12:40")], () => 20).get(2)).toBe("11:20");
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
    expect(travelMinutes(10)).toBe(45);
    expect(travelMinutes(null)).toBe(null);
  });
});

describe("freeGap", () => {
  const at = (id: number, startTime: string | null, durationMin: number | null = 60) => ({ id, startTime, durationMin });
  it("subtracts the visit and the trip there, in half hours", () => {
    expect(freeGap([at(1, "10:00", 90), at(2, "15:00")], 1, 20)).toBe(180);
    expect(gapLabel(210)).toBe("3시간 반");
  });
  it("counts only what is left of today", () => {
    expect(freeGap([at(1, "10:00"), at(2, "18:00")], 1, 20, "14:00")).toBe(210);
    expect(freeGap([at(1, "10:00"), at(2, "18:00")], 1, 20, "16:30")).toBe(null);
  });
  it("ignores short gaps and unscheduled neighbours", () => {
    expect(freeGap([at(1, "10:00"), at(2, "13:00")], 1, 20)).toBe(null);
    expect(freeGap([at(1, null), at(2, "18:00")], 1, 20)).toBe(null);
    expect(freeGap([at(1, "10:00")], 0, null)).toBe(null);
  });
});

describe("delayRest", () => {
  const day = [
    { id: 1, startTime: "09:00", durationMin: 60, visitedAt: "x" },
    { id: 2, startTime: "10:00", durationMin: 60, visitedAt: null },
    { id: 3, startTime: "13:00", durationMin: 60, visitedAt: null },
    { id: 4, startTime: "18:00", durationMin: 60, visitedAt: null },
    { id: 5, startTime: null, durationMin: null, visitedAt: null },
    { id: 6, startTime: "23:40", durationMin: 60, visitedAt: null },
  ];
  it("moves only what is still ahead, never bookings or past midnight", () => {
    expect([...delayRest(day, 30, "12:00", (id) => id === 4)]).toEqual([[3, "13:30"]]);
    expect([...delayRest(day, 30, "10:20", () => false)]).toEqual([[2, "10:30"], [3, "13:30"], [4, "18:30"]]);
  });
  it("못 옮기는 일정을 앞 일정이 앞지르지 않음", () => {
    const late = [{ id: 1, startTime: "23:20", durationMin: null }, { id: 2, startTime: "23:40", durationMin: null }];
    expect([...delayRest(late, 30, "22:00", () => false)]).toEqual([]);
    const ended = [{ id: 1, startTime: "15:00", durationMin: 180 }, { id: 2, startTime: "15:20", durationMin: 30 }, { id: 3, startTime: "19:00", durationMin: null }];
    expect([...delayRest(ended, 30, "16:30", () => false)]).toEqual([[3, "19:30"]]);
  });
});

describe("leaveHint", () => {
  it("나갈 시각·지금·늦음", () => {
    // 5km → 전철 어림 30분 + 여유 5분
    expect(leaveHint("13:00", "11:30", 5)).toEqual({ kind: "at", time: "12:25", inMin: 55 });
    expect(leaveHint("13:00", "12:28", 5)).toEqual({ kind: "now" });
    expect(leaveHint("13:00", "12:45", 5)).toEqual({ kind: "late", min: 15 });
  });
  it("알 수 없거나 필요 없을 때는 없음", () => {
    expect(leaveHint(null, "12:00", 5)).toBe(null);
    expect(leaveHint("13:00", "12:00", null)).toBe(null);
    expect(leaveHint("13:00", "12:00", 0.05)).toBe(null);
    expect(leaveHint("20:00", "09:00", 5)).toBe(null);
    expect(leaveHint("13:00", "14:00", 5)).toBe(null);
  });
});

describe("departAt", () => {
  it("이동 시간과 여유를 빼고 5분 단위로 이르게", () => {
    expect(departAt("10:00", 0.4)).toBe("09:45"); // 도보 6분 + 5분 → 9:49
    expect(departAt("10:00", 10)).toBe("09:10"); // 45분 + 5분
  });
  it("바로 앞·시각 없음·새벽은 null", () => {
    expect(departAt("10:00", 0.1)).toBe(null);
    expect(departAt(null, 3)).toBe(null);
    expect(departAt("00:20", 10)).toBe(null);
  });
});

describe("lateBy", () => {
  it("지금 나가면 늦는 만큼 — 도착 시각에 맞춰 늦추게", () => {
    // 42km = 어림 87분. 09:00 일정, 지금 09:30
    expect(lateBy("09:00", 90, "09:30", 42)).toBe(120);
    expect(lateBy("09:00", 90, "10:00", 42)).toBe(null); // 반 넘게 지났으면 다녀온 것
    expect(lateBy("09:00", 90, "09:30", 0.3)).toBe(null); // 근처
    expect(lateBy("11:00", 60, "10:30", 42)).toBe(60); // 아직 시작 전이라도
    expect(lateBy("12:30", 60, "10:30", 42)).toBe(null);
    expect([90, 60, 45].map(minutesLabel)).toEqual(["1시간 30분", "1시간", "45분"]);
  });
});
