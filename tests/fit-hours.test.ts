import { describe, it } from "node:test";
import { expect } from "./expect";
import { fitHours } from "@/lib/weekday-notes";

describe("fitHours", () => {
  const N = "영업시간: 11:00-14:00, 17:00-22:00";
  it("열기 전·쉬는 시간은 가까운 쪽으로, 머무는 동안 닫으면 당김", () => {
    expect(fitHours(N, "10:00", 60)).toBe("11:00");
    expect(fitHours(N, "16:30", 60)).toBe("17:00");
    expect(fitHours(N, "14:10", 60)).toBe("13:00");
    expect(fitHours(N, "13:00", 90)).toBe("12:30");
    expect(fitHours(N, "22:30", null)).toBe("21:00");
    expect(fitHours("영업시간: 18:00-24:00", "10:00", 90)).toBe("18:00");
    expect(fitHours("영업시간: 18:00-02:00", "17:00", 60)).toBe("18:00");
    expect(fitHours("영업시간: 18:00-02:00", "01:30", 60)).toBe("01:00");
    expect(fitHours("영업시간: 18:00-02:00", "23:30", 180)).toBe("23:00");
  });
  it("이미 맞거나 영업시간을 모르거나 안 들어가면 null", () => {
    expect(fitHours(N, "12:00", 60)).toBe(null);
    expect(fitHours(null, "12:00", 60)).toBe(null);
    expect(fitHours("영업시간: 11:00-12:00", "13:00", 120)).toBe(null);
    expect(fitHours(N, null, 60)).toBe(null);
  });
});
