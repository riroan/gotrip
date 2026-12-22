import { describe, it } from "node:test";
import { expect } from "./expect";
import { cashPerDay, compactAmount, spendLevels } from "@/lib/money";
import { cleanAmount, isExpression, parseAmount, withTax } from "@/lib/amount-input";

describe("parseAmount", () => {
  it("reads plain and comma amounts", () => {
    expect(parseAmount("1,200")).toBe(1200);
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount("１２００")).toBe(1200);
  });
  it("adds, subtracts and respects precedence", () => {
    expect(parseAmount("1200+350")).toBe(1550);
    expect(parseAmount("1000-200+50")).toBe(850);
    expect(parseAmount("100+200x3")).toBe(700);
    expect(parseAmount("9000/3")).toBe(3000);
    expect(parseAmount("0.1+0.2")).toBe(0.3);
  });
  it("ignores a trailing operator while typing", () => {
    expect(parseAmount("1200+")).toBe(1200);
  });
  it("rejects empty, malformed and divide-by-zero input", () => {
    for (const bad of ["", "+", "+5", "1++2", "1.2.3", "5÷0"]) expect(Number.isNaN(parseAmount(bad))).toBe(true);
  });
  it("knows when the text is an expression", () => {
    expect(isExpression("1200")).toBe(false);
    expect(isExpression("1200+3")).toBe(true);
    expect(cleanAmount("¥1,200 엔")).toBe("1,200");
  });
});

describe("withTax", () => {
  it("adds Japanese consumption tax and drops fractions of a yen", () => {
    expect(withTax(1980, 10)).toBe(2178);
    expect(withTax(100, 10)).toBe(110);
    expect(withTax(198, 8)).toBe(213);
    expect(withTax(150, 8)).toBe(162);
  });
});

describe("cashPerDay", () => {
  const e = (day: string, amount: number, cash = true, currency = "JPY") => ({ spentOn: `${day}T00:00:00.000Z`, amount, cash, currency });
  const list = [e("2026-12-05", 9000), e("2026-12-12", 3000), e("2026-12-14", 4000), e("2026-12-14", 999, false), e("2026-12-14", 999, true, "KRW"), e("2026-12-20", 5000)];
  it("averages only recent cash in that currency, up to today", () => {
    expect(cashPerDay(list, "JPY", { start: "2026-12-05", today: "2026-12-14" })).toBe(1000);
  });
  it("waits for the third day and ignores trips without cash", () => {
    expect(cashPerDay(list, "JPY", { start: "2026-12-13", today: "2026-12-14" })).toBe(null);
    expect(cashPerDay([], "JPY", { start: "2026-12-05", today: "2026-12-14" })).toBe(null);
  });
});

describe("spend calendar helpers", () => {
  it("shortens amounts for narrow cells", () => {
    expect(compactAmount(980)).toBe("980");
    expect(compactAmount(12300)).toBe("1.2만");
    expect(compactAmount(20000)).toBe("2만");
    expect(compactAmount(254000)).toBe("25만");
  });
  it("ranks days so one big payment does not wash out the rest", () => {
    expect(spendLevels([0, 1000, 2000, 3000, 250000])).toEqual([0, 1, 2, 3, 4]);
    expect(spendLevels([500, 500])).toEqual([1, 1]);
    expect(spendLevels([])).toEqual([]);
  });
  it("점으로 끝나도 읽음", () => {
    expect(parseAmount("12.")).toBe(12);
    expect(parseAmount("12.+3")).toBe(15);
    expect(parseAmount("1.5×2")).toBe(3);
    expect(parseAmount(".5")).toBe(0.5);
  });
});
