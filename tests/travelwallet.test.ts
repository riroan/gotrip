import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect";
import { readXlsx } from "@/lib/xlsx";
import { guessCategory, parseTravelWallet, pickNew } from "@/lib/travelwallet";

// 가짜 이용내역: 결제 4 (그중 1건은 같은 승인번호로 취소, 1건은 여행 전), 충전 1, ATM 출금 1
const rows = () => readXlsx(new Uint8Array(readFileSync(`${__dirname}/fixtures/travelwallet-sample-plain.xlsx`)));

describe("parseTravelWallet", () => {
  it("keeps card payments only and drops cancelled ones", async () => {
    const items = parseTravelWallet(await rows())!;
    expect(items.map((e) => e.memo)).toEqual(["ICHIRAN TEST", "LAWSON TEST", "BEFORE TRIP"]);
    expect(items[0]).toEqual({ amount: 1380, currency: "JPY", category: "food", memo: "ICHIRAN TEST", spentOn: "2027-03-21" });
    expect(items[1].category).toBe("living");
  });
  it("returns null for a sheet that is not a TravelWallet history", () => {
    expect(parseTravelWallet([["이름", "금액"], ["a", "1"]])).toBe(null);
  });
});

describe("pickNew", () => {
  it("skips payments outside the trip and ones already recorded (same day·currency·amount)", async () => {
    const items = parseTravelWallet(await rows())!;
    const r = pickNew(items, [{ amount: 162, currency: "JPY", spentOn: "2027-03-21T00:00:00.000Z" }], { start: "2027-03-16", end: "2027-04-09" });
    expect(r.add.map((e) => e.memo)).toEqual(["ICHIRAN TEST"]);
    expect(r.duplicate).toBe(1);
    expect(r.outside).toBe(1);
  });
  it("one existing expense absorbs only one identical payment", () => {
    const a = { amount: 160, currency: "JPY", category: "food" as const, memo: "VENDING", spentOn: "2027-03-20" };
    const r = pickNew([a, { ...a }], [{ amount: 160, currency: "JPY", spentOn: "2027-03-20" }], { start: "2027-03-16", end: "2027-04-09" });
    expect(r.add.length).toBe(1);
  });
});

describe("guessCategory", () => {
  it("reads common Japanese merchant names", () => {
    expect(guessCategory("SEVEN-ELEVEN")).toBe("living");
    expect(guessCategory("METRO BOOKSTORE")).toBe("shopping");
    expect(guessCategory("KUMAMOTOCITYTRAM/TRAINS")).toBe("transport");
    expect(guessCategory("STARBUCKS COFFEE JR OSAKA")).toBe("food");
    expect(guessCategory("SOMETHING UNKNOWN")).toBe("etc");
  });
});
