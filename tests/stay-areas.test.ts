import { describe, it } from "node:test";
import { expect } from "./expect";
import { cityOf } from "@/lib/day-title";
import { STAY_AREAS, rankStayAreas, stayAreaIn, stayCityOf, usualKm } from "@/lib/stay-areas";

const pin = (lat: number, lng: number) => ({ lat, lng });
const uenoSide = [pin(35.7148, 139.7967), pin(35.7188, 139.7765), pin(35.7101, 139.8107)]; // 센소지·국립박물관·스카이트리
const westSide = [pin(35.6852, 139.7101), pin(35.658, 139.7016), pin(35.6764, 139.6993)]; // 신주쿠 교엔·시부야·메이지 신궁

describe("한 달 묵을 동네", () => {
  it("좌표가 그 도시 안이고 이름이 겹치지 않음", () => {
    for (const a of STAY_AREAS) expect([a.name, cityOf(a)]).toEqual([a.name, a.city]);
    expect(new Set(STAY_AREAS.map((a) => a.name)).size).toBe(STAY_AREAS.length);
  });
  it("담은 곳에서 가까운 순", () => {
    const top = (pins: { lat: number; lng: number }[]) => rankStayAreas("도쿄", pins).slice(0, 3).map((r) => r.area.name);
    expect(top(uenoSide)).toContain("아사쿠사");
    expect(top(westSide)).toContain("산겐자야");
    // 당일치기 하코네는 거리 계산에서 빠짐
    expect(usualKm(pin(35.7119, 139.7967), [...uenoSide, pin(35.2324, 139.1069)])).toBe(usualKm(pin(35.7119, 139.7967), uenoSide));
    expect(rankStayAreas("도쿄", uenoSide.slice(0, 2))[0].km).toBe(null);
  });
  it("도시와 후보의 동네 읽기", () => {
    expect(stayCityOf("오사카 한 달 살기", uenoSide)).toBe("오사카");
    expect(stayCityOf("봄 여행", uenoSide)).toBe("도쿄");
    expect(stayCityOf("파리", [])).toBe(null);
    expect(stayAreaIn("긴시초역 북쪽", "도쿄")?.name).toBe("긴시초");
    expect(stayAreaIn("덴진바시 상점가", "오사카")).toBe(null);
    expect(stayAreaIn(null, "도쿄")).toBe(null);
  });
});
