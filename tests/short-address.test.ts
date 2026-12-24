import { test } from "node:test";
import { expect } from "./expect";
import { placeSubLabel, shortAddress } from "@/lib/place-label";

test("목록의 짧은 주소 — 나라·우편번호·도도부현을 뗌", () => {
  for (const [a, b] of [
    ["大阪府大阪市中央区宗右衛門町7-18", "大阪市中央区宗右衛門町7-18"],
    ["日本、〒542-0071 大阪府大阪市中央区道頓堀1-7-4", "大阪市中央区道頓堀1-7-4"],
    ["일본 〒542-0071 오사카부 오사카시 주오구 도톤보리 1조메−7−1", "오사카시 주오구 도톤보리 1조메−7−1"],
    ["1 Chome-7-1 Dotonbori, Chuo Ward, Osaka, 542-0071 일본", "1 Chome-7-1 Dotonbori, Chuo Ward, Osaka"],
    ["兵庫県姫路市本町68", "姫路市本町68"],
    ["神奈川県鎌倉市長谷4-2-28", "鎌倉市長谷4-2-28"],
    ["東京都渋谷区道玄坂2-1", "渋谷区道玄坂2-1"],
    ["대한민국 서울특별시 중구 명동길 14", "서울특별시 중구 명동길 14"],
    ["35 Rue du Mont, Paris", "35 Rue du Mont, Paris"],
    ["日本", "日本"],
    ["大阪府", "大阪府"],
  ]) expect([a, shortAddress(a)]).toEqual([a, b]);
  expect(shortAddress("교토부립 식물원 앞")).toBe("교토부립 식물원 앞");
  expect(placeSubLabel({ name: "이치란", address: "大阪府大阪市中央区" })).toBe("大阪市中央区");
  expect(placeSubLabel({ name: "x", address: null })).toBe(null);
});
