import { describe, it } from "node:test";
import { expect } from "./expect";
import { climateFor } from "@/lib/local-guide";

describe("climateFor", () => {
  it("일본은 열두 달 다 있고 낮이 아침보다 높음", () => {
    for (let m = 1; m <= 12; m++) {
      const c = climateFor("Asia/Tokyo", m)!;
      expect(c.max > c.min && c.wear.length > 0).toBe(true);
    }
  });
  it("다른 나라는 없음", () => {
    expect(climateFor("Asia/Taipei", 1)).toBe(null);
  });
});
