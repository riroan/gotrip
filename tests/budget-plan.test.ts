import { describe, it } from "node:test";
import { expect } from "./expect";
import { parsePlan, planRows, planTotal, roundMoney } from "@/lib/budget-plan";
import { budgetStatus } from "@/lib/money";

describe("항목별 예산", () => {
  it("모르는 분류·깨진 값은 버림", () => {
    expect(parsePlan('{"food":90000,"x":1,"stay":0}')).toEqual({ food: 90000 });
    expect(parsePlan("{")).toBe(null);
    expect(parsePlan(null)).toBe(null);
    expect(planTotal({ food: 90000, stay: 200000 })).toBe(290000);
  });
  it("날마다 쓰는 항목은 하루치로 비교", () => {
    const exp = [
      { amount: 20000, currency: "JPY", category: "food" },
      { amount: 10000, currency: "KRW", category: "food" },
      { amount: 500, currency: "JPY", category: null },
    ];
    const rows = planRows({ food: 90000, stay: 200000 }, "JPY", exp, { total: 30, elapsed: 5 }, (v, f) => (f === "KRW" ? v / 10 : null));
    const food = rows.find((r) => r.category === "food")!;
    expect(food.spent).toBe(21000);
    expect(food.daily).toEqual({ plan: 3000, now: 4200 });
    expect(food.fast).toBe(true);
    expect(rows.find((r) => r.category === "stay")!.fast).toBe(false);
    expect(rows.find((r) => r.category === "etc")!.plan).toBe(0);
  });
  it("아직 안 낸 숙소비는 하루에 쓸 돈에서 빼 둠", () => {
    const trip = { start: "2027-03-01", end: "2027-03-10", today: "2027-03-01" };
    expect(budgetStatus({ amount: 200000, currency: "JPY", stay: 100000 }, [], trip).perDayLeft).toBe(10000);
    expect(budgetStatus({ amount: 200000, currency: "JPY", stay: 100000 }, [{ amount: 100000, currency: "JPY", category: "stay" }], trip).perDayLeft).toBe(10000);
    expect(budgetStatus({ amount: 200000, currency: "JPY" }, [], trip).perDayLeft).toBe(20000);
  });
  it("출발 전에 낸 항공권은 하루 페이스에 안 섞임", () => {
    const flight = { amount: 40000, currency: "JPY", category: "transport", spentOn: "2026-12-23T00:00:00.000Z" };
    const train = { amount: 3000, currency: "JPY", category: "transport", spentOn: "2027-03-06T00:00:00.000Z" };
    const rows = planRows({ transport: 30000, etc: 50000 }, "JPY", [flight, train], { total: 30, elapsed: 3, start: "2027-03-05T00:00:00.000Z" }, () => null);
    expect(rows.map((r) => [r.category, r.spent])).toEqual([["transport", 3000], ["etc", 40000]]);
    const s = budgetStatus({ amount: 200000, currency: "JPY", stay: 90000 }, [flight, train], { start: "2027-03-05", end: "2027-04-03", today: "2027-03-07" });
    expect(Math.round(s.projected!)).toBe(160000); // 항공권 4만 + 숙소 9만 + 하루 1천×30
  });
  it("환율로 바꾼 금액은 유효 숫자 세 자리로", () => {
    expect([94637, 1234567, 947, 86, 0].map(roundMoney)).toEqual([94600, 1230000, 947, 86, 0]);
  });
});
