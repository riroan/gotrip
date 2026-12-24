import { describe, it } from "node:test";
import { expect } from "./expect";
import { findGarbage, garbageCity, garbageHits, garbageIn, GARBAGE_ITEMS, lastPickups, nextPickup, osakaStays } from "@/lib/garbage";
import { parseGarbage } from "@/lib/weekday-notes";

describe("findGarbage", () => {
  it("이름 먼저, 다른 이름으로도", () => {
    expect(findGarbage("페트병")[0].name).toBe("페트병");
    expect(findGarbage("맥주캔").map((x) => x.name)).toEqual(["캔"]);
    expect(findGarbage("보조 배터리")[0].kind).toBe("box");
    expect(findGarbage("우주선")).toEqual([]);
    expect(findGarbage("").length).toBe(GARBAGE_ITEMS.length);
  });
});

describe("garbageHits", () => {
  it("한 글자는 이름이 딱 그것일 때만", () => {
    expect(garbageHits("약").map((x) => x.name)).toEqual(["약"]);
    expect(garbageHits("칼").length).toBe(1);
    expect(garbageHits("물")).toEqual([]);
    expect(garbageHits(" ")).toEqual([]);
    expect(garbageHits("상자").length).toBe(2);
  });
});

describe("nextPickup", () => {
  const rules = parseGarbage("쓰레기 — 타는 쓰레기: 월·목\n쓰레기 — 안 타는 쓰레기: 첫째·셋째 금\n쓰레기 — 캔·병·페트: 수");
  it("메모의 요일에서 다음 날 — '안 타는' 을 타는 쓰레기로 읽지 않음", () => {
    // 2026-12-23 수
    expect(nextPickup(rules, "can", "2026-12-23")).toBe("2026-12-23");
    expect(nextPickup(rules, "burn", "2026-12-25")).toBe("2026-12-28");
    // 첫째 금요일이 설날(1/1) — 연말연시엔 안 걷으니 셋째 금요일
    expect(nextPickup(rules, "nonburn", "2026-12-23")).toBe("2027-01-15");
  });
  it("메모에 없는 종류·대형은 null", () => {
    expect(nextPickup(rules, "plastic", "2026-12-23")).toBe(null);
    expect(nextPickup(rules, "large", "2026-12-23")).toBe(null);
    expect(nextPickup([], "burn", "2026-12-23")).toBe(null);
  });
});

describe("lastPickups", () => {
  it("떠나기 전 마지막 수거인지 — 연말연시는 안 걷는 걸로", () => {
    const rules = parseGarbage("쓰레기 — 타는 쓰레기: 월·목\n쓰레기 — 캔·병·페트: 월");
    // 12/28 월 → 1/3 일 출국: 12/31 목은 쉬니 타는 쓰레기도 마지막
    expect(lastPickups(rules, "2026-12-28", "2027-01-03")).toEqual(["타는 쓰레기", "캔·병·페트"]);
    expect(lastPickups(rules, "2026-12-21", "2026-12-25")).toEqual(["캔·병·페트"]);
    expect(lastPickups(rules, "2026-12-21", "2026-12-28")).toEqual([]);
  });
});

describe("오사카시 분류", () => {
  const of = (q: string) => garbageIn(findGarbage(q)[0], "오사카");
  it("안 타는 쓰레기가 없고, 냄비·호일은 자원, 플라스틱 물건은 플라스틱", () => {
    expect(GARBAGE_ITEMS.some((it) => garbageIn(it, "오사카").kind === "nonburn")).toBe(false);
    expect(GARBAGE_ITEMS.filter((it) => /타는/.test(garbageIn(it, "오사카").how ?? "")).map((it) => it.name)).toEqual([]);
    expect([of("프라이팬").kind, of("알루미늄 호일").kind, of("칫솔").kind, of("우산").ko, of("우산").ja]).toEqual(["can", "can", "plastic", "보통 쓰레기", "普通ごみ"]);
    expect(garbageIn(findGarbage("우산")[0], null).ko).toBe("안 타는 쓰레기");
  });
  it("12/31에도 걷고, '보통 쓰레기' 로 적은 요일도 이어짐", () => {
    const rules = parseGarbage("쓰레기 — 보통 쓰레기: 월·목");
    expect(nextPickup(rules, "burn", "2026-12-29", "오사카")).toBe("2026-12-31");
    expect(nextPickup(rules, "burn", "2026-12-29")).toBe("2027-01-04");
    expect(lastPickups(rules, "2026-12-28", "2027-01-03", "오사카")).toEqual([]);
    expect(lastPickups(rules, "2026-12-31", "2027-01-03", "오사카")).toEqual(["보통 쓰레기"]);
  });
  it("숙소가 시내일 때만 — 고베·사카이는 아님", () => {
    const trip = (lat: number, lng: number) => ({ title: "오사카 한 달", timezone: "Asia/Tokyo", days: [], bookings: [], places: [{ id: 1, name: "집", category: "stay", lat, lng }] });
    expect(garbageCity(trip(34.6687, 135.5013))).toBe("오사카");
    expect(garbageCity(trip(34.6913, 135.183))).toBe(null);
    expect(garbageCity(trip(34.5733, 135.483))).toBe(null);
    expect(garbageCity({ ...trip(0, 0), places: [] })).toBe("오사카");
    for (const [lat, lng] of [[34.7588, 135.4972], [34.6641, 135.5636], [34.7358, 135.5636], [34.7497, 135.4755], [34.7326, 135.4246]]) expect(garbageCity(trip(lat, lng))).toBe(null);
    const by = (address: string) => osakaStays("한 달", [{ lat: null, lng: null, address }]);
    expect(["大阪府大阪市浪速区難波中1-1", "일본 오사카부 오사카시 주오구 난바", "1-2 Namba, Chuo Ward, Osaka, 542-0076"].map(by)).toEqual(["오사카", "오사카", "오사카"]);
    expect(["大阪府東大阪市足代1-1", "일본 오사카부 히가시오사카시 후세", "大阪府吹田市江坂町", "Esaka, Suita, Osaka 564-0063"].map(by)).toEqual([null, null, null, null]);
  });
});
