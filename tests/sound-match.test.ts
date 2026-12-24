import { test } from "node:test";
import { expect } from "./expect";
import { soundsLike } from "@/lib/sound-match";
import { reservedFor } from "@/lib/booking-time";

test("한글로 친 이름을 로마자·가나 이름과 소리로", () => {
  for (const [q, n] of [
    ["이치란", "Ichiran Dotonbori (Main Building)"], ["도톤보리", "Ichiran Dōtonbori"], ["기타신치", "Bird Kitashinchi 焼鳥"], ["리쿠로", "リクローおじさんの店 なんば本店"],
    ["난바", "リクローおじさんの店 なんば本店"], ["난바", "Namba Parks"], ["규카츠", "Gyukatsu Motomura"], ["모토무라", "Gyukatsu Motomura"], ["와나카", "たこ焼き わなか"],
    ["쿠시카츠", "Kushikatsu Daruma"], ["쿠시카쓰", "Kushikatsu Daruma"], ["다루마", "串カツだるま"], ["신사이바시", "Shinsaibashi-suji"], ["우동", "Udon Shin"], ["라멘", "Ramen Nagi"],
    ["오쇼", "Gyoza no Ohsho"], ["교토", "% ARABICA Kyoto"], ["스시로", "スシロー 難波"], ["잇푸도", "Ippudo"], ["츠텐카쿠", "Tsutenkaku"], ["아라시야마", "Arashiyama"], ["신바시", "Shimbashi"],
  ]) expect([q, n, soundsLike(q, n)]).toEqual([q, n, true]);
  for (const [q, n] of [["우동", "Futon Shop"], ["교토", "Check in, go to the front desk"], ["신사", "Shinsaibashi"], ["라멘", "Yamanaka"], ["이", "Ichiran"], ["이치란", "Ippudo"], ["이치란", "一蘭"], ["난바", "Umeda"], ["우메다", null], ["ichiran", "Ichiran"]] as const)
    expect([q, n, soundsLike(q, n)]).toEqual([q, n, false]);
});

test("한글 제목 예약이 영어 이름 장소의 예약인지 — 낱말이 전부 맞을 때만", () => {
  const b = (title: string) => [{ kind: "activity", title }];
  expect(reservedFor(b("규카츠 모토무라 저녁 예약"), ["Gyukatsu Motomura Namba"])).toBe(true);
  expect(reservedFor(b("도톤보리 크루즈"), ["Ichiran Dotonbori"])).toBe(false);
  expect(reservedFor(b("스시 예약"), ["Sushi Zanmai"])).toBe(false);
  expect(reservedFor(b("도톤보리"), ["Ichiran Dotonbori"])).toBe(false);
  expect(reservedFor(b("저녁 예약"), ["Ichiran Dotonbori"])).toBe(false);
  expect(reservedFor(b("규카츠 모토무라 저녁"), ["미정 — 규카츠 모토무라"])).toBe(true);
  expect(reservedFor(b("하루카스 저녁"), ["하루카스 300"])).toBe(true);
  for (const [t, n] of [["다루마 저녁 7시 2명", "쿠시카츠 다루마 도톤보리점"], ["유니버설 입장권", "유니버설 스튜디오 재팬"], ["이치란 저녁", "이치란 도톤보리점"], ["다루마 저녁", "쿠시카츠 다루마 도톤보리점"], ["가이유칸 예약", "오사카 가이유칸"], ["유니버설 예약", "유니버설 스튜디오 재팬"], ["이치란 저녁", "이치란(도톤보리점)"], ["一蘭 저녁", "一蘭 道頓堀店"], ["Harukas 저녁", "Abeno Harukas 300"], ["도톤보리 크루즈", "도톤보리 리버크루즈"], ["텐노지 동물원", "텐노지 동물원"]])
    expect(reservedFor(b(t), [n])).toBe(true);
  for (const [t, n] of [["텐노지 저녁", "텐노지 동물원"], ["신세카이 저녁 예약", "쿠시카츠 다루마 신세카이 본점"], ["나라 점심", "나라 공원"], ["기온 저녁", "기온 시조 거리"], ["크리스마스 디너", "우메다 크리스마스 마켓"], ["와규 저녁", "와규 이치로쿠"], ["신세카이 쿠시카츠 저녁", "쿠시카츠 다루마 신세카이 본점"], ["텐노지 스시 저녁", "스시 잔마이 텐노지점"], ["고베 저녁", "고베 포트타워"]])
    expect(reservedFor(b(t), [n])).toBe(false);
  expect(reservedFor(b("규카츠 저녁"), ["미정 — 규카츠 모토무라"])).toBe(false);
  expect(reservedFor(b("오사카성 투어"), ["나라 공원 투어"])).toBe(false);
});
