import { describe, it } from "node:test";
import { expect } from "./expect";
import { guessCategory } from "@/lib/travelwallet";
import { hasStayTonight, stayGaps } from "@/lib/stay-gaps";
import { isOutdoor } from "@/lib/weather";
import { footprint } from "@/lib/footprint";
import { rankStays } from "@/lib/stay-options";

const b = (kind: string, s: string, e: string | null) => ({ kind, startAt: `${s}:00.000Z`, endAt: e && `${e}:00.000Z`, localTime: true });
const T = ["2026-12-27", "2027-01-25"] as const;

describe("검토에서 나온 것들", () => {
  it("가져온 카드 내역 — 부킹닷컴은 숙소, 한큐 전철은 교통", () => {
    expect(["BOOKING.COM", "HANKYU RAILWAY", "HANKYU DEPT UMEDA", "METRO BOOKSTORE", "KINOKUNIYA BOOKS"].map(guessCategory)).toEqual(["stay", "transport", "shopping", "shopping", "shopping"]);
  });
  it("체크아웃을 안 적은 숙소도 잘 곳으로", () => {
    const a = b("stay", "2026-12-27T15:00", "2027-01-10T10:00");
    expect(stayGaps(...T, [a, b("stay", "2027-01-10T15:00", null)])).toEqual([]);
    expect(hasStayTonight(...T, [a, b("stay", "2027-01-10T15:00", null)], "2027-01-10")).toBe(true);
    // 다음 숙소까지만 — 그 뒤 빈 밤은 그대로
    expect(stayGaps(...T, [b("stay", "2026-12-27T15:00", null), b("stay", "2027-01-10T15:00", "2027-01-20T10:00")])).toEqual([{ from: "2027-01-20", to: "2027-01-24", nights: 5 }]);
  });
  it("며칠짜리 렌터카는 잘 곳이 아님, 야간버스는 맞음", () => {
    const s = [b("stay", "2026-12-27T15:00", "2027-01-10T10:00"), b("stay", "2027-01-13T15:00", "2027-01-25T10:00")];
    expect(stayGaps(...T, [...s, b("transport", "2027-01-10T10:00", "2027-01-13T18:00")])[0]?.nights).toBe(3);
    const bus = [b("stay", "2026-12-27T15:00", "2027-01-10T10:00"), b("stay", "2027-01-11T15:00", "2027-01-25T10:00"), b("transport", "2027-01-10T22:30", "2027-01-11T07:00")];
    expect(stayGaps(...T, bus)).toEqual([]);
  });
  it("이름에 川·park 가 든 가게·호텔은 야외가 아님", () => {
    for (const name of ["中川政七商店 梅田店", "川福 本店", "品川プリンスホテル", "桜井食堂", "Park Hyatt Hotel", "Parkside"]) expect([name, isOutdoor({ name })]).toEqual([name, false]);
    for (const name of ["오사카성 공원", "目黒川", "Ueno Park", "한강", "鴨川沿い", "桜の通り抜け", "신주쿠 교엔"]) expect([name, isOutdoor({ name })]).toEqual([name, true]);
  });
  it("위치 모르는 곳을 건너 거리를 이음", () => {
    const it = (placeId: number) => ({ placeId, visitedAt: null, rating: null });
    const places = [{ id: 1, name: "우메다", lat: 34.7, lng: 135.5 }, { id: 2, name: "우동", lat: null, lng: null }, { id: 3, name: "기요미즈데라", lat: 34.99, lng: 135.78 }];
    expect(Math.round(footprint({ days: [{ date: "2026-12-27", items: [it(1), it(2), it(3)] }], places }).km)).toBe(41);
  });
  it("'전체' 값은 적은 박수에 맞춰 줄여 셈", () => {
    const o = (name: string, per: "total" | "night", rent: number, nights?: number) => ({ id: name, name, currency: "JPY", per, rent, nights });
    expect(rankStays([o("먼슬리", "total", 180000, 29), o("호텔", "night", 7000)], 15, (v) => v).map((r) => r.option.name)).toEqual(["먼슬리", "호텔"]);
  });
});
