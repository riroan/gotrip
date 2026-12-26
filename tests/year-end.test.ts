import { describe, it } from "node:test";
import { expect } from "./expect";
import { citySpots, NEAR_TOWNS, SPOT_CITIES } from "@/lib/city-spots";
import { closureRange, LONG_SHUT, shutYearEnd, YEAR_END, shutLabel, shutOn as shutPlace, yearEndIn, yearEndOf } from "@/lib/year-end";

import { detourOn, shutOn } from "@/lib/day-courses";

describe("연말연시에 쉬는 명소", () => {
  it("이름·좌표가 명소 모아보기와 같음", () => {
    const all = [...SPOT_CITIES, ...NEAR_TOWNS].flatMap(citySpots);
    expect(YEAR_END.filter((x) => (!x.match || all.some((s) => s.ja === x.ja)) && !all.some((s) => s.ja === x.ja && s.name === x.name && s.lat === x.lat && s.lng === x.lng)).map((x) => x.name)).toEqual([]);
    expect(YEAR_END.every((x) => x.from <= x.to)).toBe(true);
  });
  it("백화점 — 담아 둔 이름으로 알아보고, 역이나 다른 도시 지점은 아님", () => {
    const p = (name: string, lat = 34.7028, lng = 135.4985) => ({ name, lat, lng, notes: null });
    expect(shutPlace(p("한큐백화점 우메다본점"), "2027-01-02")).toBe(true);
    expect(shutPlace(p("한큐백화점 우메다본점"), "2027-01-03")).toBe(false);
    const um = ["JR 오사카역 다이마루 백화점", "다이마루 백화점 우메다점", "우메다 다이마루", "大丸 大阪・梅田店", "Daimaru Osaka Umeda", "우메다 한큐", "한큐 본점", "Hankyu Umeda", "阪急 うめだ本店", "阪神 梅田本店"];
    expect(um.filter((n) => !shutPlace(p(n, 34.702, 135.497), "2027-01-02"))).toEqual([]);
    expect(["한큐 우메다역", "阪急大阪梅田駅", "Hankyu Umeda Station", "한큐 우메다 호텔", "우메다 한큐 3번가", "한큐 우메다 지하상가", "阪急梅田 かっぱ横丁", "Hankyu Umeda Sta.", "한큐 우메다역에서 만나기"].filter((n) => shutPlace(p(n), "2027-01-02"))).toEqual([]);
    expect(["난바 시티 호텔", "다카시마야 앞 버스 정류장"].filter((n) => shutPlace(p(n, 34.664, 135.5018), "2027-01-01"))).toEqual([]);
    expect(shutPlace(p("덴노지 긴테쓰 백화점", 34.6459, 135.5138), "2027-01-01")).toBe(true);
    expect(shutPlace(p("하루카스 300", 34.6459, 135.5138), "2027-01-01")).toBe(false);
    expect(shutPlace(p("다이마루 신사이바시점", 34.6735, 135.5011), "2027-01-02")).toBe(false);
    expect(shutPlace(p("교토 다카시마야", 35.0035, 135.7692), "2027-01-02")).toBe(false);
    expect(shutLabel(p("大阪高島屋", 34.6645, 135.5015), "2027-01-01")).toBe("연말연시 휴무 1/1–1/2");
  });
  it("여행 날짜와 겹치는 것만, 확인한 해만", () => {
    expect(yearEndIn("오사카", ["2026-12-31"]).map((x) => x.name)).toEqual([
      "오사카성",
      "오사카 역사박물관",
      "덴노지 동물원",
      "반파쿠 기념공원",
      "국립국제미술관",
      "오사카 시립과학관",
      "컵누들 뮤지엄 이케다",
      "오사카 주거박물관",
      "나라 국립박물관",
      "니조성",
    ]);
    expect(yearEndIn("오사카", ["2027-01-03"]).map((x) => x.name)).toEqual(["오사카 역사박물관", "국립국제미술관", "오사카 시립과학관", "오사카 주거박물관", "구로몬 시장"]);
    expect(shutPlace({ name: "구로몬 시장", lat: 34.6654, lng: 135.5062, notes: null }, "2027-01-02")).toBe(false);
    expect(shutPlace({ name: "고코엔", lat: 34.8384, lng: 134.69, notes: null }, "2026-12-30")).toBe(true);
    expect(yearEndIn("오사카", ["2027-12-31"])).toEqual([]);
    expect(yearEndIn(null, ["2026-12-31"])).toEqual([]);
  });
  it("담아 둔 장소는 이름이나 자리로, 일부만 쉬는 곳은 휴무로 안 침", () => {
    const castle = yearEndOf({ name: "Osaka Castle", lat: 34.6874, lng: 135.5262 }, "2026-12-30");
    expect(castle?.part).toBe("천수각");
    expect(closureRange(castle!)).toBe("12/28–1/1");
    expect(yearEndOf({ name: "니조성", lat: null, lng: null }, "2027-01-01")).toBe(null);
    expect(shutYearEnd("大阪城", "2026-12-30")).toBe(false);
    expect(shutYearEnd("二条城", "2026-12-30")).toBe(true);
  });
  it("좌표가 겹치기 쉬운 곳은 이름까지 봐야 휴무", () => {
    const at = (name: string, lat: number, lng: number) => ({ name, alias: null, lat, lng });
    // 바로 옆에 붙은 나카노시마 미술관은 국립국제미술관이 아님
    expect(yearEndOf(at("오사카 나카노시마 미술관", 34.6917, 135.4917), "2026-12-30")).toBeNull();
    expect(yearEndOf(at("The National Museum of Art, Osaka", 34.6919, 135.4921), "2027-01-04")?.to).toBe("2027-01-04");
    expect(yearEndOf(at("Tennoji Zoo", 34.6503, 135.5065), "2026-12-31")?.name).toBe("덴노지 동물원");
    expect(yearEndOf(at("Tennoji Zoo", 34.6503, 135.5065), "2027-01-01")).toBeNull();
    expect(yearEndOf(at("텐노지 동물원", 34.6503, 135.5065), "2026-12-30")?.name).toBe("덴노지 동물원");
    // 장보기 체인은 이름과 도시로
    const life = { ...at("라이프 난바점 (LIFE なんば店)", 34.6636, 135.4946), notes: null };
    expect(["2026-12-31", "2027-01-01", "2027-01-03", "2027-01-04"].map((d) => shutPlace(life, d))).toEqual([false, true, true, false]);
    expect(shutLabel(life, "2027-01-02")).toBe("연말연시 휴무 1/1–1/3");
    const on = (n: string) => !!yearEndOf(at(n, 34.68, 135.47), "2027-01-01");
    expect(["ライフ西九条店", "라이프", "라이프 니시쿠조점", "LIFE なんば店", "Life Supermarket Namba", "セントラルスクエアなんば店"].filter((n) => !on(n))).toEqual([]);
    expect(["굿라이프 카페 난바점", "무지 라이프 카페 신사이바시점", "라이프 카페 난바점", "Good Life Coffee Store", "THE LIFE STYLE STORE Osaka", "Life Drugstore", "Life Coffee Store", "BOOK LIFE 本店", "센트럴 스퀘어 호텔", "ライフスタイル雑貨店"].filter(on)).toEqual([]);
    expect(yearEndOf(at("라이프", 35.69, 139.7), "2027-01-01")).toBeNull();
    // 요코하마점은 다른 곳
    expect(yearEndOf(at("컵누들 박물관", 35.4554, 139.6389), "2026-12-30")).toBeNull();
    expect(yearEndOf(at("만박기념공원", 34.806, 135.53), "2026-12-30")).toBeNull();
  });
  it("점검으로 길게 쉬는 곳·운휴 구간은 그 날짜에만", () => {
    const names = new Set([...SPOT_CITIES, ...NEAR_TOWNS].flatMap(citySpots).map((s) => s.ja));
    expect(LONG_SHUT.filter((x) => !names.has(x.ja))).toEqual([]);
    expect(shutOn("고베 당일치기", "2027-02-01")).toEqual(["누노비키 허브원"]);
    expect(shutOn("고베 당일치기", "2027-02-13")).toEqual([]);
    expect(!!detourOn("하코네", "2027-01-12")).toBe(true);
    expect(detourOn("하코네", "2027-01-11")).toBeNull();
  });
});
