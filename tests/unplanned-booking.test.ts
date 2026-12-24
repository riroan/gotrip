import { test } from "node:test";
import { expect } from "./expect";
import { unplannedBooking } from "@/lib/booking-time";

const places = [{ id: 1, name: "규카츠 모토무라 난바점", alias: null }, { id: 2, name: "이치란 도톤보리점", alias: null }, { id: 3, name: "이치란 우메다점", alias: null }];
const it = (id: number, placeId: number, visitedAt: string | null = null) => ({ id, placeId, visitedAt });
const trip = { places, days: [{ date: "2026-12-24", items: [it(9, 1, "x")] }, { date: "2026-12-25", items: [] as ReturnType<typeof it>[] }, { date: "2026-12-26", items: [it(7, 1)] }] };
const at = (title: string, date: string, kind = "activity") => unplannedBooking(trip, { kind, title, date }, 1);

test("예약한 가게가 그날 일정에 없으면 알려 줌", () => {
  expect(at("모토무라 저녁", "2026-12-25")?.planned ?? null).toEqual({ itemId: 7, dayIdx: 2 });
  expect(at("모토무라 저녁", "2026-12-26")).toBe(null); // 그날 이미 있음
  expect(at("이치란 점심", "2026-12-25")).toBe(null); // 지점이 둘이라 어디인지 모름
  expect(at("모토무라 저녁", "2027-02-01")).toBe(null); // 여행 밖
  expect(at("모토무라 저녁", "2026-12-25", "transport")).toBe(null);
  const two = { ...trip, days: trip.days.slice(0, 2) };
  const r = unplannedBooking(two, { kind: "activity", title: "모토무라 저녁", date: "2026-12-25" }, 1);
  expect([r?.place.id, r?.dayIdx, r?.planned]).toEqual([1, 1, null]); // 다녀온 것만 있으면 새로 넣기
});
