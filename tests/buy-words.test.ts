import { describe, it } from "node:test";
import { expect } from "./expect";
import { askFor, buyWord, shopOf } from "@/lib/buy-words";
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
  it("keeps Japanese that is already written", () => {
    expect(buyWord("キットカット 말차")!.ja).toBe("キットカット");
    expect(askFor(buyWord("안약")!).local).toBe("目薬はありますか？");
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
