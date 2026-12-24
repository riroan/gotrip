import { test } from "node:test";
import { expect } from "./expect";
import { lastRates, rateUnit } from "@/lib/fx";
import { pickNew, type ImportedExpense } from "@/lib/travelwallet";

test("환율 한 줄 단위 — 엔은 100, 동은 1000 단위로", () => {
  expect(rateUnit(9.2)).toBe(100);
  expect(rateUnit(0.055)).toBe(1000);
  expect(rateUnit(43)).toBe(1);
  expect(rateUnit(1400)).toBe(1);
});

test("새로 못 받으면 전에 받은 환율 — 다른 통화 조합으로 받아 둔 것도", () => {
  expect(lastRates([null, {}, { JPY: 9.2, USD: 1400 }], ["JPY"])).toEqual({ JPY: 9.2 });
  expect(lastRates([], ["JPY"])).toEqual({});
});

test("현금으로 적은 같은 금액이 있어도 카드 결제는 새로 가져옴", () => {
  const card: ImportedExpense = { amount: 160, currency: "JPY", category: "living", memo: "LAWSON", spentOn: "2026-12-10" };
  const range = { start: "2026-12-05", end: "2027-01-03" };
  const had = { amount: 160, currency: "JPY", spentOn: "2026-12-10T00:00:00.000Z" };
  expect(pickNew([card], [{ ...had, cash: true }], range).add).toHaveLength(1);
  expect(pickNew([card], [{ ...had, cash: false }], range).add).toHaveLength(0);
});
