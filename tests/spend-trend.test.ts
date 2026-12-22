import { describe, it } from "node:test";
import { expect } from "./expect";
import { spendTrend } from "@/lib/money";

const e = (day: number, amount: number, category: string | null = "food", currency = "JPY") => ({ amount, currency, category, spentOn: `2026-12-${String(day).padStart(2, "0")}` });
const run = (list: ReturnType<typeof e>[], idx: number) => spendTrend(list, "JPY", "2026-12-01T00:00:00.000Z", idx);

describe("spendTrend", () => {
  it("어제까지 같은 날수끼리 — 오늘·숙소·다른 통화는 빼고", () => {
    // 12/16(16일째): 최근 7일 = 9~15일, 그 전 = 2~8일
    const r = run([e(1, 9999), e(2, 1000), e(8, 1000), e(9, 1000), e(15, 1500, "shopping"), e(16, 50000), e(12, 90000, "stay"), e(12, 5, "food", "USD")], 15);
    expect(r?.days).toBe(7);
    expect(Math.round(r!.pct)).toBe(25);
    expect(r?.category).toBe("shopping");
  });
  it("초반엔 짧게, 줄었으면 가장 많이 준 분류", () => {
    const r = run([e(1, 3000), e(2, 1000, "transport"), e(4, 500), e(6, 900, "transport")], 6);
    expect(r?.days).toBe(3);
    expect(Math.round(r!.pct)).toBe(-65);
    expect(r?.category).toBe("food");
  });
  it("엿새 전·견줄 기록이 없으면 null", () => {
    expect(run([e(1, 100), e(4, 100)], 5)).toBe(null);
    expect(run([e(9, 100)], 10)).toBe(null);
  });
});
