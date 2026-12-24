import { test } from "node:test";
import { expect } from "./expect";
import { pullCloses } from "@/lib/hooks/use-pull-to-close";
import { stayHomeOn } from "@/lib/day-hops";
import { formatMoney } from "@/lib/money";

test("시트 끌어내리기 — 많이 끌거나 빠르게 튕겨야 닫힘", () => {
  expect(pullCloses(121, 0)).toBe(true);
  expect(pullCloses(60, 0.2)).toBe(false);
  expect(pullCloses(60, 0.9)).toBe(true);
  expect(pullCloses(20, 2)).toBe(false); // 손끝이 튄 것
});

test("숙소를 기억해 두더라도 예약·장소가 바뀌면 새로 셈", () => {
  const days = [{ date: "2026-12-05T00:00:00.000Z", items: [] }];
  const stay = { kind: "stay", title: "난바 레지던스", startAt: "2026-12-05T15:00:00.000Z", endAt: "2026-12-07T10:00:00.000Z", localTime: true };
  const a = { id: 1, name: "난바 레지던스", category: "stay", lat: 34.6, lng: 135.5 };
  const trip = { days, bookings: [stay], places: [a] };
  expect(stayHomeOn(trip, "2026-12-05")?.id).toBe(1);
  expect(stayHomeOn({ ...trip, bookings: [] }, "2026-12-05")).toBe(undefined);
  expect(stayHomeOn({ ...trip, places: [{ ...a, id: 9 }] }, "2026-12-05")?.id).toBe(9);
  expect(stayHomeOn(trip, "2026-12-07")).toBe(undefined);
});

test("금액 표시는 통화마다 따로", () => {
  expect([formatMoney(1200, "JPY"), formatMoney(1200.5, "USD"), formatMoney(-300, "JPY")]).toEqual(["¥1,200", "US$1,200.50", "\u2212¥300"]);
});
