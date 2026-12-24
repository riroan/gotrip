import { describe, it } from "node:test";
import { expect } from "./expect";
import { planQuickAdd, splitQuickAdd } from "@/lib/checklist-import";

describe("splitQuickAdd", () => {
  it("쉼표로 여러 개, 숫자 쉼표는 그대로", () => {
    expect(splitQuickAdd("우유, 계란,빵、물 ,")).toEqual(["우유", "계란", "빵", "물"]);
    expect(splitQuickAdd("우유,2L 생수")).toEqual(["우유", "2L 생수"]);
    expect(splitQuickAdd("계란,3분 카레,빵")).toEqual(["계란", "3분 카레", "빵"]);
    expect(splitQuickAdd("엔화 10,000엔 환전")).toEqual(["엔화 10,000엔 환전"]);
  });
});

describe("planQuickAdd", () => {
  const items = [
    { id: 1, text: "우유", done: true },
    { id: 2, text: "계란", done: false },
    { id: -3, text: "빵", done: true }, // 아직 저장 전인 것도 되살림,
  ];
  it("산 적 있는 건 되살리고, 있는 건 건너뛰고, 나머지는 새로", () => {
    const r = planQuickAdd(["우유 ", "계란", "빵", "물", "물"], items);
    expect(r.reopen.map((x) => x.id)).toEqual([1, -3]);
    expect(r.already.map((x) => x.id)).toEqual([2]);
    expect(r.create).toEqual(["물"]);
  });
});
