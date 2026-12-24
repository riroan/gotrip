import { describe, it } from "node:test";
import { calendarFeed, type FeedTrip } from "@/lib/calendar-feed";
import { expect } from "./expect";

const day = (id: number, date: string, title: string | null = null, items: FeedTrip["days"][number]["items"] = []) => ({
  id,
  date: new Date(`${date}T00:00:00Z`),
  title,
  items,
});
const place = (name: string, address: string | null = null) => ({ name, alias: null, address });
const trip: FeedTrip = {
  id: 1,
  title: "오사카 한 달",
  notes: "쓰레기 — 타는 쓰레기: 월·목\n와이파이: secret-pass",
  days: [
    day(10, "2026-12-24", null, [
      { id: 1, startTime: "23:30", durationMin: 90, place: place("라멘집", "大阪市中央区1-1") },
      { id: 2, startTime: null, durationMin: null, place: place("도톤보리") },
    ]),
    day(11, "2026-12-25", "교토 당일치기"),
    day(12, "2026-12-31"),
  ],
  bookings: [
    { id: 5, kind: "stay", title: "난바 레지던스", startAt: new Date("2026-12-05T15:00:00Z"), endAt: new Date("2027-01-03T10:00:00Z"), localTime: true, location: "難波中1-1" },
    { id: 6, kind: "flight", title: "KE723 인천 → 간사이", startAt: new Date("2026-12-05T09:05:00Z"), endAt: new Date("2026-12-05T11:00:00Z"), localTime: true, location: null },
    { id: 7, kind: "transport", title: "옛 방식", startAt: new Date("2026-12-26T01:15:00Z"), endAt: null, localTime: false, location: null },
  ],
};
// 접힌 줄을 다시 펴서 봄
const text = calendarFeed([trip], new Date("2026-12-24T00:00:00Z")).replace(/\r\n /g, "");
const event = (uid: string) => text.split("BEGIN:VEVENT").find((e) => e.includes(`UID:gotrip-${uid}@gotrip`)) ?? "";

describe("calendar feed", () => {
  it("puts timed places on the wall clock, crossing midnight", () => {
    expect(event("item-1").includes("DTSTART:20261224T233000\r\nDTEND:20261225T010000")).toBe(true);
    expect(event("item-1").includes("LOCATION:大阪市中央区1-1")).toBe(true);
  });
  it("folds a day name and untimed places into one all-day event", () => {
    expect(event("day-10").includes("DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261225\r\nSUMMARY:도톤보리")).toBe(true);
    expect(event("day-11").includes("SUMMARY:교토 당일치기")).toBe(true);
    expect(event("day-12")).toBe("");
  });
  it("shows a month-long stay as check-in and check-out only", () => {
    expect(event("booking-5").includes("DTEND:20261205T160000")).toBe(true);
    expect(event("booking-5-out").includes("DTSTART:20270103T100000")).toBe(true);
  });
  it("keeps legacy bookings as real instants and warns before flights", () => {
    expect(event("booking-7").includes("DTSTART:20261226T011500Z")).toBe(true);
    expect(event("booking-6").includes("TRIGGER:-PT4H")).toBe(true);
  });
  it("marks pickup days, asks to check over New Year, and never leaks notes", () => {
    expect(event("garbage-10").includes("타는 쓰레기")).toBe(true); // 목
    // 12/31 목 — 오사카시는 걷고, 다른 동네는 저마다 다름
    expect(event("garbage-12").includes("걷는지 확인")).toBe(false);
    const kobe = calendarFeed([{ ...trip, places: [{ lat: 34.6913, lng: 135.183, address: null }] }], new Date("2026-12-24T00:00:00Z")).replace(/\r\n /g, "");
    expect(kobe.split("BEGIN:VEVENT").find((e) => e.includes("UID:gotrip-garbage-12@"))!.includes("걷는지 확인")).toBe(true);
    expect(text.includes("secret-pass")).toBe(false);
  });
});
