import { test } from "node:test";
import { expect } from "./expect";
import { dueTime, placeBooking } from "@/lib/booking-time";

test("일정 시각보다 예약이 이르면 예약에 맞춰 나섬", () => {
  expect(dueTime("09:00", "08:30")).toBe("08:30");
  expect(dueTime("18:00", "18:30")).toBe("18:00");
  expect(dueTime(null, "18:30")).toBe("18:30");
  expect(dueTime("09:00", undefined)).toBe("09:00");
  // 점심 예약은 지났고 저녁에 또 가는 곳
  expect(dueTime("18:00", "12:00", "15:00")).toBe("18:00");
});

test("그날 그 장소의 예약만", () => {
  const b = [
    { kind: "activity", title: "이치란 도톤보리", startAt: "2026-12-28T08:30:00.000Z", endAt: null, localTime: true },
    { kind: "stay", title: "Ichiran Dotonbori", startAt: "2026-12-28T15:00:00.000Z", endAt: null, localTime: true },
  ];
  expect(placeBooking(b, "2026-12-28", ["Ichiran Dotonbori"])?.time).toBe("08:30");
  expect(placeBooking(b, "2026-12-29", ["Ichiran Dotonbori"])?.time).toBe(undefined);
});
