import { describe, it } from "node:test";
import { expect } from "./expect";
import { rankStays, stayTotal, staysText } from "@/lib/stay-options";
import { stayOptionsSchema, type StayOption } from "@/lib/schemas/stay-option";

const opt = (o: Partial<StayOption>): StayOption => ({ id: "a", name: "A", currency: "JPY", per: "night", rent: 0, ...o });

describe("숙소 후보", () => {
  it("단위마다 총액 — 관리비는 집세 단위로, 청소비는 한 번, 보증금은 빼고", () => {
    expect(stayTotal(opt({ rent: 5000, utility: 800, once: 30000, deposit: 50000 }), 29)).toBe(5800 * 29 + 30000);
    expect(stayTotal(opt({ per: "month", rent: 150000, utility: 15000, once: 20000 }), 30)).toBe(185000);
    expect(stayTotal(opt({ per: "total", rent: 200000, utility: 999 }), 29)).toBe(200000);
  });
  it("다른 통화도 같은 기준으로 줄 세우고, 환율을 모르면 맨 뒤", () => {
    const list = [opt({ id: "x", name: "달러", currency: "USD", per: "total", rent: 1 }), opt({ id: "k", name: "원화", currency: "KRW", per: "total", rent: 900000 }), opt({ id: "j", name: "엔화", per: "total", rent: 120000 })];
    const rows = rankStays(list, 30, (v, f) => (f === "JPY" ? v : f === "KRW" ? v / 9 : null));
    expect(rows.map((r) => r.option.id)).toEqual(["k", "j", "x"]);
    expect(rows.map((r) => r.more)).toEqual([0, 20000, null]);
    expect(staysText("도쿄", 30, rows).includes("1. 원화")).toBe(true);
  });
  it("http 링크만", () => {
    expect(stayOptionsSchema.safeParse([opt({ rent: 1, link: "javascript:alert(1)" })]).success).toBe(false);
    expect(stayOptionsSchema.safeParse([opt({ rent: 1, link: "https://a.b/c" })]).success).toBe(true);
  });
});
