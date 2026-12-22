import { describe, it } from "node:test";
import { expect } from "./expect";
import { searchTrip } from "@/lib/trip-search";
import { localGuideFor } from "@/lib/local-guide";
import type { TripDetail } from "@/lib/hooks/trip-data/core";

const place = (id: number, name: string, over: Partial<TripDetail["places"][number]> = {}): TripDetail["places"][number] => ({
  id, name, alias: null, address: null, lat: null, lng: null, category: null, link: null, notes: null, googlePlaceId: null, ...over,
});
const expense = (id: number, memo: string | null, amount: number, day = "2026-12-05"): TripDetail["expenses"][number] => ({
  id, memo, amount, currency: "JPY", category: "food", cash: false, spentOn: `${day}T00:00:00.000Z`,
}) as TripDetail["expenses"][number];
const item = (id: number, placeId: number, memo: string | null = null) => ({
  id, placeId, order: 0, startTime: null, durationMin: null, memo, visitedAt: null, rating: null,
});
const trip = {
  id: 1, title: "오사카", timezone: "Asia/Tokyo",
  notes: "와이파이: gotrip-5G / 1234\n도어락: \n집주인: 090-1234-5678",
  days: [
    { id: 1, date: "2026-12-05T00:00:00Z", order: 0, notes: null, items: [item(1, 3), item(2, 1, "창가 자리 부탁")] },
    { id: 2, date: "2026-12-06T00:00:00Z", order: 1, notes: null, items: [item(3, 3)] },
  ],
  places: [
    place(1, "가게 41"),
    place(2, "가게 4", { address: "교토 시조", notes: "소바\n라멘도 맛있음" }),
    place(3, "금각사", { alias: "골든 템플" }),
  ],
  bookings: [{ id: 7, kind: "stay", title: "난바 아파트", startAt: "2026-12-05T06:00:00Z", endAt: null, localTime: true, location: "오사카시", code: "HMABC123", notes: null }],
  checklists: [
    { id: 1, text: "우산 사기", category: "buy", done: true, order: 0 },
    { id: 2, text: "우산꽂이", category: "buy", done: false, order: 1 },
  ],
  expenses: [expense(1, "Suica 충전", 3000), expense(2, "Suica 충전", 2000, "2026-12-06"), expense(3, null, 1200)],
} as unknown as TripDetail;

describe("searchTrip", () => {
  it("returns nothing for a blank query", () => {
    expect(searchTrip(trip, "  ").total).toBe(0);
  });
  it("ranks an exact place name before longer ones", () => {
    expect(searchTrip(trip, "가게 4").places.map((p) => p.placeId)).toEqual([2, 1]);
  });
  it("ignores spacing and matches aliases, with every day the place is on", () => {
    expect(searchTrip(trip, "금각 사").places[0].days).toEqual([1, 2]);
    expect(searchTrip(trip, "골든템플").places[0].placeId).toBe(3);
  });
  it("requires every word, across address and notes, and shows the matching line", () => {
    const hit = searchTrip(trip, "교토 라멘").places;
    expect(hit.map((p) => p.placeId)).toEqual([2]);
    expect(hit[0].sub).toBe("라멘도 맛있음");
    expect(searchTrip(trip, "교토 우동").places).toEqual([]);
  });
  it("finds a place by the note on its day item", () => {
    expect(searchTrip(trip, "창가").places[0].sub).toBe("창가 자리 부탁");
  });
  it("finds bookings by code", () => {
    expect(searchTrip(trip, "hmabc").bookings[0].sub).toBe("HMABC123");
  });
  it("groups expenses by memo and finds them by amount", () => {
    const e = searchTrip(trip, "suica").expenses;
    expect(e.length).toBe(1);
    expect([e[0].count, e[0].totals[0][1], e[0].lastDate]).toEqual([2, 5000, "2026-12-06"]);
    expect(searchTrip(trip, "1,200").expenses[0].query).toBe("1200");
  });
  it("lists open checklist items first when equally relevant", () => {
    expect(searchTrip(trip, "우산").checks.map((c) => c.checkId)).toEqual([2, 1]);
  });
  it("skips unfilled note slots", () => {
    expect(searchTrip(trip, "도어락").notes).toEqual([]);
    expect(searchTrip(trip, "와이파이").notes[0].line).toBe("와이파이: gotrip-5G / 1234");
  });
  it("includes guide phrases and info only when a guide is given", () => {
    expect(searchTrip(trip, "봉투").phrases).toEqual([]);
    expect(searchTrip(trip, "봉투", localGuideFor("Asia/Tokyo")).phrases.length > 0).toBe(true);
  });
});

import { JA_READ } from "@/lib/ja-read";
import { JA_SEASON } from "@/lib/ja-season";
describe("일본 읽기·제철 표", () => {
  it("한 표 안에 같은 글자가 두 번 없고, 열두 달이 다 있음", () => {
    for (const list of [...JA_READ.map((g) => g.items), ...Object.values(JA_SEASON)]) expect(new Set(list.map((x) => x.local)).size).toBe(list.length);
    expect(Object.keys(JA_SEASON).length).toBe(12);
  });
});
