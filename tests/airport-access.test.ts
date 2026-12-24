import { describe, it } from "node:test";
import { headingOut } from "@/lib/airports";
import { expect } from "./expect";
import { AIRPORTS, airportsOf, ridesFor, stayAreaOf, landingOf } from "@/lib/airport-access";
import { STAY_AREAS } from "@/lib/stay-areas";

const b = (kind: string, title: string, startAt: string, location: string | null = null) => ({ kind, title, startAt, location });
const trip = (title: string, bookings: ReturnType<typeof b>[] = []) => ({ title, timezone: "Asia/Tokyo", places: [], bookings });

describe("공항에서 숙소까지", () => {
  it("near 에 적은 동네는 모두 아는 동네, 아는 동네마다 편한 길이 있음", () => {
    const names = new Set(STAY_AREAS.map((a) => a.name));
    const near = AIRPORTS.flatMap((a) => a.rides.flatMap((r) => r.near));
    expect(near.filter((n) => !names.has(n))).toEqual([]);
    expect([...names].filter((n) => !near.includes(n))).toEqual([]);
  });
  it("항공권에 적힌 공항, 없으면 도시의 공항", () => {
    expect(airportsOf(trip("도쿄 한 달")).map((a) => a.code)).toEqual(["NRT", "HND"]);
    const f = [b("flight", "ICN → HND", "2027-03-05"), b("flight", "나리타 → 인천", "2027-04-03")];
    expect(airportsOf(trip("도쿄 한 달", f)).map((a) => a.code)).toEqual(["HND"]);
    expect(airportsOf(trip("도쿄 한 달", f), true).map((a) => a.code)).toEqual(["NRT"]);
    expect(airportsOf({ ...trip("타이베이"), timezone: "Asia/Taipei" })).toEqual([]);
  });
  it("숙소 동네에 편한 길이 맨 위로", () => {
    const area = stayAreaOf(trip("도쿄 한 달", [b("stay", "먼슬리맨션 1K", "2027-03-05", "긴시초")]));
    expect(area?.name).toBe("긴시초");
    expect(ridesFor(AIRPORTS[0], area)[0].ride.name).toBe("게이세이 액세스 특급");
    expect(ridesFor(AIRPORTS[0], null).map((r) => r.fits)).toEqual([false, false, false, false]);
  });
  it("숙소를 옮긴 여행 — 내린 날은 첫 숙소, 돌아가는 날은 마지막 숙소. 모르는 동네면 다른 숙소로 대신하지 않음", () => {
    const kix = AIRPORTS.find((a) => a.code === "KIX")!;
    const moved = trip("오사카·교토 한 달", [b("stay", "난바 레지던스", "2026-12-05", "난바"), b("stay", "교토역 앞 호텔", "2026-12-20")]);
    expect(stayAreaOf(moved, { airport: kix })?.name).toBe("난바");
    expect(stayAreaOf(moved, { airport: kix, out: true })?.name).toBe("교토역");
    const unknown = trip("오사카 한 달", [b("stay", "난바 레지던스", "2026-12-05"), b("stay", "이름 모를 집", "2026-12-20")]);
    expect(stayAreaOf(unknown, { airport: kix, out: true })).toBeNull();
    const at = STAY_AREAS.find((a) => a.name === "덴노지")!;
    expect(stayAreaOf(unknown, { airport: kix, out: true, home: { lat: at.lat, lng: at.lng, category: "stay" } })?.name).toBe("덴노지");
  });
});

describe("도착 시각", () => {
  const days = ["2027-03-05", "2027-03-06", "2027-03-07"].map((d) => ({ date: `${d}T00:00:00.000Z` }));
  const flight = (at: string) => ({ kind: "flight", endAt: `${at}:00.000Z`, localTime: true });
  it("경유면 그날 마지막 도착, 다음 날 국내선이나 귀국편은 안 봄", () => {
    const got = landingOf({ days, bookings: [flight("2027-03-05T14:00"), flight("2027-03-05T22:30"), flight("2027-03-06T09:00"), flight("2027-03-07T21:00")] });
    expect(got).toEqual({ time: "22:30", late: true });
    expect(landingOf({ days, bookings: [flight("2027-03-07T21:00")] })).toBe(null);
  });
});

describe("headingOut", () => {
  it("공항 도착 권장 시각 한 시간 전부터", () => {
    expect([headingOut("15:55", false, "12:54"), headingOut("15:55", false, "12:55"), headingOut("15:55", true, "12:55")]).toEqual([false, true, false]);
    expect([headingOut("01:20", false, "00:05"), headingOut(undefined, false, "12:00")]).toEqual([true, false]);
    // 01:00 비행기 — 전날 22시부터. 낮 비행기는 전날 밤에 안 걸림
    expect([headingOut("01:00", false, "21:59", true), headingOut("01:00", false, "22:00", true), headingOut("15:55", false, "23:30", true)]).toEqual([false, true, false]);
  });
});
