import { describe, it } from "node:test";
import { expect } from "./expect";
import { compareOffers, discounted, passBreakEven } from "@/lib/shop-math";

describe("마트 계산", () => {
  it("할인 스티커", () => {
    expect(discounted(498, 20)).toBe(398);
    expect(discounted(498, 50)).toBe(249);
    expect(discounted(1000, 30)).toBe(700);
  });
  it("100g 당 비교", () => {
    const r = compareOffers({ price: 298, size: 500 }, { price: 498, size: 1000 })!;
    expect(r.cheaper).toBe(1);
    expect(r.pct).toBe(16);
    expect(Math.round(r.per100[0] * 10) / 10).toBe(59.6);
    expect(compareOffers({ price: 100, size: 100 }, { price: 200, size: 200 })!.cheaper).toBe(null);
    expect(compareOffers({ price: 100, size: 0 }, { price: 200, size: 200 })).toBe(null);
    expect(compareOffers({ price: NaN, size: 10 }, { price: 200, size: 200 })).toBe(null);
  });
  it("1일권 본전", () => {
    expect(passBreakEven(820, 240, 1)).toEqual({ rides: 4, perDay: 4 });
    expect(passBreakEven(720, 240, 1)).toEqual({ rides: 3, perDay: 3 });
    expect(passBreakEven(10000, 240, 30)).toEqual({ rides: 42, perDay: 1.4 });
    expect(passBreakEven(820, NaN, 1)).toBe(null);
    expect(passBreakEven(820, 240, 0)).toBe(null);
  });
});
