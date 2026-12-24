import { describe, it } from "node:test";
import { expect } from "./expect";
import { bookingSoon } from "@/lib/booking-time";

const ev = (time: string, kind = "activity") => [{ booking: { kind }, time }];
const it0 = (startTime: string | null, visitedAt: string | null = null) => ({ startTime, visitedAt });

describe("bookingSoon — 예약이 코앞이면 '다음 일정' 보다 위", () => {
  it("90분 안의 예약만, 숙소·지난 것 빼고", () => {
    expect(!!bookingSoon(ev("19:00"), "18:30", [it0(null)])).toBe(true);
    expect(!!bookingSoon(ev("19:00"), "17:29", [])).toBe(false);
    expect(!!bookingSoon(ev("19:00"), "19:01", [])).toBe(false);
    expect(!!bookingSoon(ev("10:00", "stay"), "09:30", [])).toBe(false);
  });
  it("그 전에 시각 적은 일정이 남았으면 그 일정이 먼저", () => {
    expect(!!bookingSoon(ev("19:00"), "18:00", [it0("18:15")])).toBe(false);
    expect(!!bookingSoon(ev("19:00"), "18:00", [it0("18:15", "done")])).toBe(true);
    expect(!!bookingSoon(ev("19:00"), "18:30", [it0("18:15"), it0("20:00")])).toBe(true);
  });
  it("먼저 있는 체크인이 아니라 코앞인 그 예약을 돌려줌", () => {
    expect(bookingSoon([...ev("15:00", "stay"), ...ev("15:30")], "14:30", [])?.time).toBe("15:30");
  });
});
