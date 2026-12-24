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

test("일본에서 진짜로 적는 메모", () => {
  const want: Record<string, string> = {
    food: "이치란,돈가스,가스트 아침,파스타,우버이츠,오사카성 도시락,파스쿠찌 커피,신사역 카페,이온음료,약과,떡볶이,규카츠,호로요이,맥날,꽃게,전기구이 통닭",
    living: "마츠모토키요시,약,파스,물티슈,전기세,가스비,세리아,라이프,치과,목욕탕,이온",
    transport: "난카이,한큐,하루카,스이카 카드 충전,우버,렌트카,주유,교토 렌트 자전거",
    sight: "하루카스 전망대,오사카성,도톤보리 크루즈,오미쿠지,유람선",
    shopping: "한큐백화점,이온몰,로프트,포켓몬센터,우산,ABC마트,꽃,신사이바시 쇼핑",
    etc: "코인로커,짐 보관,EMS,통신비,팁",
  };
  for (const [cat, list] of Object.entries(want)) for (const m of list.split(",")) expect([m, g(m)]).toEqual([m, cat]);
  for (const m of ["수도권", "디디에", "배 표", "기모노 렌트", "신사복"]) expect([m, g(m)]).toEqual([m, null]);
});
