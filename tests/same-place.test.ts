import { describe, it } from "node:test";
import { expect } from "./expect";
import { findSame } from "@/lib/same-place";

describe("이미 담아 둔 곳", () => {
  const at = { lat: 34.6636, lng: 135.4946 };
  const ps = [
    { id: 1, name: "라이프 난바점", alias: "동네 마트", link: "https://maps.app.goo.gl/a", googlePlaceId: "G1", ...at },
    { id: 2, name: "스타벅스", alias: null, link: null, googlePlaceId: null, ...at },
  ];
  const id = (x: Parameters<typeof findSame>[1]) => findSame(ps, x)?.id;
  it("구글 id·링크·이름이 같으면", () => {
    expect(id({ name: "", googlePlaceId: "G1" })).toBe(1);
    expect(id({ name: "LIFE", link: "https://maps.app.goo.gl/a" })).toBe(1);
    expect(id({ name: "동네 마트", ...at })).toBe(1);
  });
  it("이름만 같고 멀거나, 옆 가게면 아님", () => {
    expect(id({ name: "스타벅스", lat: 34.7025, lng: 135.4959 })).toBe(undefined);
    expect(id({ name: "스타벅스 리저브", ...at })).toBe(undefined);
    expect(id({ name: "", ...at })).toBe(undefined);
  });
});
