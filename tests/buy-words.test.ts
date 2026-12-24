import { describe, it } from "node:test";
import { expect } from "./expect";
import { askFor, buyHits, buyWord, shopOf } from "@/lib/buy-words";
import { suggestedBuyList } from "@/lib/checklist-suggest";

describe("buyWord", () => {
  it("prefers the longer, more specific word", () => {
    expect(buyWord("주방 세제")!.ja).toBe("食器用洗剤");
    expect(buyWord("동전파스 2개")!.ja).toBe("ロイヒつぼ膏");
    expect(buyWord("물티슈")!.ja).toBe("ウェットティッシュ");
  });
  it("matches one-letter words only as whole words", () => {
    expect(buyWord("물 2L")!.ja).toBe("水");
    expect(buyWord("엄마 선물")).toBe(null);
  });
  it("앞말이 아니라 물건 이름(끝말)으로", () => {
    expect(["보조배터리", "감자칩", "소금빵", "우유식빵", "커피 필터", "사과주스", "버터쿠키"].map((t) => buyWord(t)?.ja ?? null)).toEqual([
      "モバイルバッテリー", "ポテトチップス", null, "食パン", "コーヒーフィルター", "ジュース", null,
    ]);
    expect(["비타민C", "샴푸 리필", "샴푸리필", "저지방우유 2개", "AA건전지"].map((t) => buyWord(t)?.ja ?? null)).toEqual([
      "ビタミン剤", "シャンプー", "シャンプー", "牛乳", "乾電池",
    ]);
  });
  it("keeps Japanese that is already written", () => {
    expect(buyWord("キットカット 말차")!.ja).toBe("キットカット");
    expect(askFor(buyWord("안약")!).local).toBe("目薬はありますか？");
  });
  it("한 달 장보기 낱말 — 고기 부위·채소·세제까지, 한 글자는 딱 그것일 때만", () => {
    expect(["삼겹살 300g", "국산 닭가슴살", "무 반 개", "고무장갑", "욕실 세제", "컵라면", "라면", "전자모기향", "김", "튀김"].map((t) => buyWord(t)?.ja ?? null)).toEqual([
      "豚バラ肉", "鶏むね肉", "大根", "ゴム手袋", "お風呂用洗剤", "カップ麺", "袋麺", "蚊取り線香", "海苔", null,
    ]);
    expect([shopOf("돼지고기"), shopOf("연고"), shopOf("프라이팬")]).toEqual(["super", "drug", "home"]);
  });
  it("knows most of our own suggestions", () => {
    const known = suggestedBuyList("Asia/Tokyo").filter((t) => buyWord(t));
    expect(known.length >= 8).toBe(true);
  });
});

describe("shopOf", () => {
  it("어느 가게 물건인지", () => {
    expect(["우유 1L", "두통약", "주방 세제", "킷캣 말차", "엄마 선물", "선물용 커피", "ロイヒつぼ膏", "조카 장난감"].map(shopOf)).toEqual([
      "super", "drug", "home", "gift", "gift", "gift", "drug", null,
    ]);
  });
});

describe("buyHits", () => {
  it("치는 중인 말로도, 한 글자는 딱 그것만", () => {
    expect(buyHits("감기")[0]).toEqual({ ko: "감기약", ja: "風邪薬", reading: "카제구스리" });
    expect(buyHits("물").map((w) => w.ko)).toEqual(["물"]);
    expect(buyHits("세제").length).toBe(4);
    expect(buyHits("우유식빵")[0].ja).toBe("食パン");
  });
  it("물건이 아닌 말엔 없음", () => {
    for (const q of ["와이파이", "숙소", "병원", "우", " "]) expect(buyHits(q)).toHaveLength(0);
  });
});
