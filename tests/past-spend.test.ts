import { describe, it } from "node:test";
import { expect } from "./expect";
import { pastSpend, pastToItems } from "@/lib/past-spend";

const e = (day: string, amount: number, category: string | null, currency = "JPY") => ({ spentOn: `2026-12-${day}T00:00:00.000Z`, amount, category, currency });
const trip = (expenses: ReturnType<typeof e>[]) => ({ title: "오사카", startDate: "2026-12-05", endDate: "2027-01-03", expenses });

describe("지난 여행 하루 지출", () => {
  it("첫날부터 마지막으로 적은 날까지로 나누고, 출발 전·숙소는 뺌", () => {
    const p = pastSpend(trip([e("01", 90000, "food"), e("05", 3000, "food"), e("07", 6000, "food"), e("09", 1000, "transport"), e("09", 200000, "stay"), e("06", 5, "food", "USD")]))!;
    expect(p.days).toBe(5);
    expect(p.perDay).toEqual({ food: 1800, transport: 200 });
  });
  it("사흘도 안 적었으면 없음", () => expect(pastSpend(trip([e("05", 1, "food"), e("06", 1, "food")]))).toBe(null));
  it("날마다 쓰는 건 하루치, 나머지는 새 여행 길이만큼", () => {
    expect(pastToItems({ title: "", currency: "JPY", days: 10, perDay: { food: 3246.5, sight: 512, living: 0.2 } }, 30)).toEqual({ food: 3200, sight: 15400 });
  });
});
