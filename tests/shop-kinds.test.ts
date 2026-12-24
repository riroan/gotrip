import { describe, it } from "node:test";
import { expect } from "./expect";
import { nearbyUrl, shopKinds } from "@/lib/shop-kinds";

const first = (q: string) => shopKinds(q)[0]?.ja ?? null;
describe("shopKinds", () => {
  it("한국말로 친 가게를 일본어로", () => {
    expect(first("미용실")).toBe("美容室");
    expect(first("코인 노래방")).toBe("カラオケ");
    expect(first("다이소")).toBe("100円ショップ");
    expect(first("약국")).toBe("ドラッグストア");
    expect(first("스시")).toBe("寿司");
    expect(first("환전")).toBe("外貨両替");
  });
  it("한 글자나 모르는 말엔 안 나옴", () => {
    expect(shopKinds("빵")).toEqual([]);
    expect(shopKinds("금각사")).toEqual([]);
    expect(shopKinds("")).toEqual([]);
  });
  it("지도 주소에 글자를 안전하게", () => expect(nearbyUrl("歯医者 梅田")).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("歯医者 梅田")}`));
});
