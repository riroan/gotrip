import { describe, it } from "node:test";
import { expect } from "./expect";
import { QueryClient } from "@tanstack/react-query";
import { adoptRendered, tripKey, type TripDetail } from "@/lib/hooks/trip-data/core";
import { defaultCurrency } from "@/lib/money";
import { tripStats } from "@/lib/trip-stats";

describe("홈·결산·여행 화면 검토", () => {
  it("방금 고친 여행이 기기에 있던 옛 화면에 가려지지 않음", () => {
    const qc = new QueryClient();
    const title = () => qc.getQueryData<TripDetail>(tripKey(1))?.title;
    const trip = (t: string) => ({ id: 1, title: t }) as TripDetail;
    qc.setQueryData(tripKey(1), trip("옛 이름"), { updatedAt: 1000 });
    adoptRendered(qc, 1, trip("새 이름"), 2000);
    expect(title()).toBe("새 이름");
    // 서비스워커가 준 옛 화면은 안 씀
    adoptRendered(qc, 1, trip("옛 이름"), 1500);
    expect(title()).toBe("새 이름");
    // 저장이 막 끝나 다시 받기로 한 것도 그대로 (그 전에 그려 간 화면일 수 있음)
    qc.setQueryData(tripKey(1), trip("방금 저장"), { updatedAt: 3000 });
    void qc.invalidateQueries({ queryKey: tripKey(1) });
    adoptRendered(qc, 1, trip("저장 전"), 4000);
    expect(title()).toBe("방금 저장");
    qc.clear();
  });
  it("괌·하와이는 달러, 발리는 루피아", () => {
    expect(["Pacific/Guam", "Pacific/Honolulu", "Asia/Makassar", "Asia/Tokyo"].map(defaultCurrency)).toEqual(["USD", "USD", "IDR", "JPY"]);
  });
  it("결산 하루 평균은 그 통화를 쓴 여행의 날로, 겹치는 날은 한 번만", () => {
    const t = (id: number, startDate: string, endDate: string, amount: number, currency: string) => ({ id, title: `${id}`, startDate, endDate, places: 0, visited: 0, expenses: amount ? [{ amount, currency, category: null, memo: null }, { amount: 0, currency, category: null, memo: null }] : [] });
    const s = tripStats([t(1, "2026-01-01", "2026-01-30", 300000, "JPY"), t(2, "2026-01-10", "2026-01-14", 0, "JPY"), { ...t(3, "2026-03-01", "2026-03-10", 0, "KRW"), expenses: [{ amount: 50000, currency: "KRW", category: null, memo: null }] }], "2026-12-24");
    expect([s.main, s.days, s.spendDays]).toEqual(["JPY", 40, 30]);
  });
});
