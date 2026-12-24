import { test } from "node:test";
import { expect } from "./expect";
import { guessExpenseCategory as g } from "@/lib/expense-guess";

test("메모로 분류 짐작", () => {
  const cases: [string, string | null][] = [
    ["택시", "transport"], ["공항버스 티켓", "transport"], ["스이카 충전", "transport"], ["스카이라이너", "transport"],
    ["미술관", "sight"], ["유니버스 굿즈", "shopping"], ["패밀리마트", "food"], ["이온 마트", "living"], ["스마트폰 케이스", null],
    ["이치란 라멘", "food"], ["술", "food"], ["산책", null], ["책", "shopping"], ["코인세탁", "living"], ["숙소 잔금", "stay"],
    ["여행자 보험", "etc"], ["STARBUCKS UMEDA", "food"], ["로손", "food"], ["ㅇㅇ", null], ["", null], ["세", null],
  ];
  for (const [memo, want] of cases) expect(`${memo}:${g(memo)}`).toBe(`${memo}:${want}`);
});

test("전에 같은 메모를 다른 분류로 적었으면 그대로 따라감 (가장 최근 것)", () => {
  const history = [
    { memo: "로손", category: "food" },
    { memo: "로손 ", category: "living" },
    { memo: "로손", category: null },
  ];
  expect(g("로손", history)).toBe("living");
});
