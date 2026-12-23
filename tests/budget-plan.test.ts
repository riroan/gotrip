import { describe, it } from "node:test";
import { expect } from "./expect";
import { parsePlan, planRows, planTotal } from "@/lib/budget-plan";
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
});
