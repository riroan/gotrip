import { describe, it } from "node:test";
import { expect } from "./expect";
import { guessPlaceKind } from "@/lib/place-guess";

describe("guessPlaceKind", () => {
  for (const [name, kind] of [
    ["이치란 라멘 도톤보리", "food"],
    ["一蘭 ラーメン", "food"],
    ["야키니쿠 리키마루", "food"],
    ["스타벅스 신사이바시", "cafe"],
    ["丸福珈琲店", "cafe"],
    ["스미요시 신사", "sight"],
    ["오사카성", "sight"],
    ["大阪城", "sight"],
    ["국립국제미술관 카페", "sight"],
    ["난바 호텔", "stay"],
    ["신사이바시스지", null],
    ["돈키호테 도톤보리", null],
    ["이비인후과", null],
    ["가게 40", null],
  ] as const)
    it(name, () => expect(guessPlaceKind(name)).toBe(kind));
});
