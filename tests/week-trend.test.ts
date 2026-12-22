import { describe, it } from "node:test";
import { expect } from "./expect";
import { weekTrend } from "@/lib/money";

const e = (day: number, amount: number, category: string | null = "food", currency = "JPY") => ({ amount, currency, category, spentOn: `2026-12-${String(day).padStart(2, "0")}` });
const run = (list: ReturnType<typeof e>[], idx: number) => weekTrend(list, "JPY", "2026-12-01T00:00:00.000Z", idx);

describe("weekTrend", () => {
  it("지난주의 같은 날 수만큼만 견줌, 숙소·다른 통화는 빼고", () => {
    // 둘째 주 셋째 날(12/10) — 지난주는 1~3일만
    const r = run([e(1, 1000), e(3, 1000), e(5, 9000), e(8, 1000), e(10, 1500, "shopping"), e(9, 90000, "stay"), e(9, 5, "food", "USD")], 9);
    expect(Math.round(r!.pct)).toBe(25);
    expect(r!.category).toBe("shopping");
  });
  it("줄었으면 가장 많이 준 분류", () => {
    const r = run([e(1, 3000), e(2, 1000, "transport"), e(8, 500), e(9, 900, "transport")], 8);
    expect(Math.round(r!.pct)).toBe(-65);
    expect(r!.category).toBe("food");
  });
  it("첫 주·주 첫날·견줄 기록이 없으면 null", () => {
    expect(run([e(1, 100)], 3)).toBe(null);
    expect(run([e(1, 100), e(8, 100)], 7)).toBe(null);
    expect(run([e(9, 100)], 8)).toBe(null);
  });
});
