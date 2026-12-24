import { describe, it } from "node:test";
import { expect } from "./expect";
import { dayMatcher, searchTrip } from "@/lib/trip-search";
import { searchExtras } from "@/lib/search-extra";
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

describe("찾기에 덧붙인 것", () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ id: i, date: new Date(Date.UTC(2026, 11, 5 + i)).toISOString(), order: i, title: null, notes: null, items: [] }));
  const stay = { ...trip, days, places: [place(9, "집", { category: "stay", lat: 34.6687, lng: 135.5013 })] } as unknown as TripDetail;
  const extras = searchExtras(stay);
  const find = (q: string) => searchTrip(stay, q, localGuideFor("Asia/Tokyo"), 8, extras);
  it("여행자가 칠 법한 말은 빈손으로 안 돌아옴", () => {
    const words = ["화장실", "환불", "막차", "약국", "환전", "이코카", "전자레인지", "라피트", "설날", "크리스마스", "스카이빌딩", "USJ", "금각사", "청수사", "수족관", "콘센트"];
    expect(words.filter((w) => find(w).total === 0)).toEqual([]);
    expect(find("화장실").phrases[0].local).toBe("トイレはどこですか？");
    expect(find("약국").phrases.map((p) => p.ko)).toEqual(["약국 어디예요?"]);
    expect(find("스카이빌딩").infos.some((x) => x.spot != null)).toBe(true);
  });
  it("교토 장소가 하나 있어도 근교(나라·히메지)가 남음", () => {
    const two = searchExtras({ ...stay, places: [...stay.places, place(10, "기요미즈데라", { lat: 34.9949, lng: 135.785 })] } as TripDetail);
    const names = new Set(two.map((x) => x.title));
    expect(["도다이지", "금각사", "유니버설 스튜디오 재팬"].filter((n) => !names.has(n))).toEqual([]);
    expect(two.some((x) => x.body.startsWith("히메지"))).toBe(true);
  });
  it("일본 밖 여행엔 없음", () => expect(searchExtras({ ...stay, timezone: "Asia/Taipei" })).toEqual([]));

  it("finds days by date words", () => {
    const at = (q: string) => searchTrip(trip, q).days.map((d) => d.idx);
    for (const q of ["12/6", "12.06", "12월 6일", "2026-12-06", "6일", "D2", "day 2", "2일차"]) expect(at(q)).toEqual([1]);
    expect(searchTrip(trip, "12/6").days[0].places).toEqual(["골든 템플"]);
    for (const q of ["12", "6", "13/6", "12/6 라멘", "가게 41"]) expect(at(q)).toEqual([]);
  });

  it("knows tomorrow", () => {
    const m = dayMatcher("내일", "2026-12-31")!;
    expect([m("2027-01-01", 0), m("2026-12-31", 0)]).toEqual([true, false]);
  });
});

describe("동네·종류로 찾기", () => {
  const p = (id: number, name: string, category: string, lat: number, lng: number, address: string) => ({ ...place(id, name, { address }), category, lat, lng });
  const t = { ...trip, bookings: [], checklists: [], expenses: [], notes: null, days: [{ ...trip.days[0], items: [{ ...item(1, 1), visitedAt: "2026-12-05T03:00:00Z" }] }],
    places: [p(1, "Bird 焼鳥", "food", 34.6985, 135.497, "大阪府大阪市北区"), p(2, "HARBS", "cafe", 34.702, 135.496, "大阪府大阪市北区"), p(3, "福太郎", "food", 34.665, 135.503, "大阪府大阪市中央区"), p(4, "% ARABICA", "cafe", 34.998, 135.779, "京都府京都市")] } as unknown as TripDetail;
  const ids = (q: string) => searchTrip(t, q).places.map((x) => x.placeId);
  it("finds places near a neighbourhood, unvisited first", () => {
    expect(ids("우메다")).toEqual([2, 1]);
    expect(ids("우메다역 맛집")).toEqual([1]);
    expect(ids("난바 맛집")).toEqual([3]);
    expect(ids("교토 카페")).toEqual([4]);
  });
  it("does not list everything for the base city", () => {
    expect(ids("오사카")).toEqual([]);
  });
});
