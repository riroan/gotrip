import { describe, it } from "node:test";
import { expect } from "./expect";
import { AIRPORTS, airportsOf, ridesFor, stayAreaOf } from "@/lib/airport-access";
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
});
