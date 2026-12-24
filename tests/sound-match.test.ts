import { test } from "node:test";
import { expect } from "./expect";
import { soundsLike } from "@/lib/sound-match";

test("한글로 친 이름을 로마자·가나 이름과 소리로", () => {
  for (const [q, n] of [
    ["이치란", "Ichiran Dotonbori (Main Building)"], ["도톤보리", "Ichiran Dōtonbori"], ["기타신치", "Bird Kitashinchi 焼鳥"], ["리쿠로", "リクローおじさんの店 なんば本店"],
    ["난바", "リクローおじさんの店 なんば本店"], ["난바", "Namba Parks"], ["규카츠", "Gyukatsu Motomura"], ["모토무라", "Gyukatsu Motomura"], ["와나카", "たこ焼き わなか"],
    ["쿠시카츠", "Kushikatsu Daruma"], ["쿠시카쓰", "Kushikatsu Daruma"], ["다루마", "串カツだるま"], ["신사이바시", "Shinsaibashi-suji"], ["우동", "Udon Shin"], ["라멘", "Ramen Nagi"],
    ["오쇼", "Gyoza no Ohsho"], ["교토", "% ARABICA Kyoto"], ["스시로", "スシロー 難波"], ["잇푸도", "Ippudo"], ["츠텐카쿠", "Tsutenkaku"], ["아라시야마", "Arashiyama"], ["신바시", "Shimbashi"],
  ]) expect([q, n, soundsLike(q, n)]).toEqual([q, n, true]);
  for (const [q, n] of [["우동", "Futon Shop"], ["라멘", "Yamanaka"], ["이", "Ichiran"], ["이치란", "Ippudo"], ["이치란", "一蘭"], ["난바", "Umeda"], ["우메다", null], ["ichiran", "Ichiran"]] as const)
    expect([q, n, soundsLike(q, n)]).toEqual([q, n, false]);
});
