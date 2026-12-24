import { describe, it } from "node:test";
import { expect } from "./expect";
import { areasIn, inAreas } from "@/lib/areas";
import { NEAR_TOWNS, SPOT_CITIES, citySpots, hasSpot, spotCitiesFor, spotNotes, spotsIn } from "@/lib/city-spots";
import { cityOf } from "@/lib/day-title";
import { closedOn, needsReservation, openHours, reservationOpens } from "@/lib/weekday-notes";

describe("대표 명소", () => {
  it("좌표가 그 도시 안, 이름·자리가 겹치지 않음", () => {
    for (const c of SPOT_CITIES) {
      const list = citySpots(c);
      expect(new Set(list.map((s) => s.name)).size).toBe(list.length);
      for (const s of list) {
        const near = cityOf(s);
        // 요코하마·나라처럼 옆 도시로 읽히지 않는지 (지브리·반파쿠는 도심에서 떨어져 있어도 가장 가까운 큰 도시)
        if (near !== c) throw new Error(`${s.name}: ${near}`);
        const same = list.filter((o) => hasSpot(o, [s]));
        if (same.length !== 1) throw new Error(`${s.name} 자리 겹침: ${same.map((o) => o.name)}`);
      }
    }
  });
  it("메모의 휴무·예약을 앱이 읽음, 안내 문장은 잘못 읽지 않음", () => {
    const by = (c: string, n: string) => citySpots(c).find((s) => s.name === n)!;
    const ghibli = spotNotes(by("도쿄", "지브리 미술관"));
    expect(needsReservation(ghibli)).toBe(true);
    expect(closedOn(ghibli, "2027-03-09")).toBe(true);
    expect(reservationOpens(spotNotes(by("도쿄", "지브리 미술관")), "2027-03-05")).toBe("2027-02-10");
    expect(reservationOpens(spotNotes(by("도쿄", "지브리 미술관")), "2027-01-05")).toBe("2026-12-10");
    const ueno = spotNotes(by("도쿄", "도쿄 국립박물관"));
    expect(closedOn(ueno, "2027-03-08")).toBe(true);
    // 3/22(월) 대체휴일 → 열고 3/23 쉼
    expect(closedOn(ueno, "2027-03-22")).toBe(false);
    expect(closedOn(ueno, "2027-03-23")).toBe(true);
    for (const c of [...SPOT_CITIES, ...NEAR_TOWNS])
      for (const s of citySpots(c)) {
        const n = spotNotes(s);
        if (!!s.reserve !== needsReservation(n)) throw new Error(`예약: ${s.name}`);
        if (openHours(n).length) throw new Error(`영업시간으로 읽힘: ${s.name}`);
        const closed = Array.from({ length: 28 }, (_, i) => `2027-04-${String(i + 1).padStart(2, "0")}`).filter((d) => closedOn(n, d)).length;
        // 매주면 네 번, "둘째·넷째 화" 는 두 번, "셋째 화" 는 한 번
        const nth = (s.closed?.match(/째/g) ?? []).length;
        if (closed !== (s.closed ? nth || 4 : 0)) throw new Error(`휴무 ${closed}일: ${s.name}`);
      }
  });
  it("숙소·여행 이름의 도시가 앞", () => {
    expect(spotCitiesFor("오사카 한 달 살기", [])[0]).toBe("오사카");
    expect(spotCitiesFor("봄 여행", [{ lat: 33.59, lng: 130.4 }])[0]).toBe("후쿠오카");
    expect(spotCitiesFor("x", []).length).toBe(SPOT_CITIES.length);
    expect(spotCitiesFor("도쿄 한 달", []).slice(0, 3)).toEqual(["도쿄", "가마쿠라", "에노시마"]);
  });
  it("근교 명소는 그 동네 안 — 하루 이름으로 찾음", () => {
    for (const t of NEAR_TOWNS) {
      const areas = areasIn(`${t} 당일치기`);
      if (areas.length === 0) throw new Error(`동네 없음: ${t}`);
      const list = citySpots(t);
      for (const s of list) {
        if (inAreas(s, areas) == null) throw new Error(`${s.name}: ${t} 밖`);
        if (list.filter((o) => hasSpot(o, [s])).length !== 1) throw new Error(`${s.name} 자리 겹침`);
      }
    }
    expect(spotsIn(areasIn("하코네 당일치기")).length).toBe(5);
    expect(spotsIn(areasIn("가마쿠라·에노시마 당일치기")).length).toBe(7);
    expect(spotsIn(areasIn("우에노 쪽")).map((s) => s.name)).toContain("국립서양미술관");
    expect(spotsIn(areasIn("쉬는 날"))).toEqual([]);
  });
});
