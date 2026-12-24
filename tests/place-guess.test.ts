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
    ["아리마 온천 호텔", "stay"],
    ["城崎温泉 旅館", "stay"],
    ["Park Hyatt Tokyo", "stay"],
    ["유니버설 포트 호텔", "stay"],
    ["스타벅스 우에노공원점", "cafe"],
    ["신사동 고깃집", "food"],
    ["정원 이자카야", "food"],
    ["신요코하마 라멘박물관", "sight"],
    ["유니버설 스튜디오 재팬", "sight"],
    ["우에노공원", "sight"],
    ["신사역", null],
    ["난바역 앞 이치란 라멘", "food"],
    ["우에노공원역 3번 출구", null],
    ["나라공원 주차장", null],
    ["신사이바시스지", null],
    ["돈키호테 도톤보리", null],
    ["이비인후과", null],
    ["가게 40", null],
  ] as const)
    it(name, () => expect(guessPlaceKind(name)).toBe(kind));
});
