import { describe, it } from "node:test";
import { expect } from "./expect";
import { CITY_FOOD, foodCityOf, foodName } from "@/lib/city-food";

describe("도시별 먹어 볼 것", () => {
  it("이름·설명이 있고 도시 안에서 겹치지 않음", () => {
    for (const list of Object.values(CITY_FOOD)) {
      expect(new Set(list.map((f) => f.local)).size).toBe(list.length);
      for (const f of list) expect([f.local, f.ko.includes(" — "), foodName(f).length <= 10]).toEqual([f.local, true, true]);
    }
  });
  it("그날 동선 → 여행 이름 → 장소 순", () => {
    const fukuoka = { lat: 33.59, lng: 130.4 };
    expect(foodCityOf("오사카 한 달", [], fukuoka)).toBe("후쿠오카");
    expect(foodCityOf("오사카 한 달", [fukuoka])).toBe("오사카");
    expect(foodCityOf("봄", [fukuoka])).toBe("후쿠오카");
    expect(foodCityOf("오사카 한 달", [], { lat: 34.3853, lng: 132.4553 })).toBe(null); // 히로시마
    expect(foodCityOf("파리", [])).toBe(null);
  });
});
