import { describe, it } from "node:test";
import { expect } from "./expect";
import { favorites, recommendText } from "@/lib/recommend";

const place = (id: number, name: string, category: string | null) => ({ id, name, alias: null, address: "주소", lat: id === 9 ? null : 34.6, lng: id === 9 ? null : 135.5, category, link: null, notes: null, googlePlaceId: null });
const item = (placeId: number, rating: number | null, memo: string | null = null, visited = true) => ({ id: placeId, placeId, order: 0, startTime: null, durationMin: null, memo, visitedAt: visited ? "x" : null, rating });
const trip = {
  places: [place(1, "라멘집", "food"), place(2, "공원", null), place(3, "우리 집", "stay"), place(4, "별로", "food"), place(5, "안 감", "food"), place(9, "카페", "cafe")],
  days: [
    { id: 1, date: "2026-12-01", items: [item(1, 4, "웨이팅\n30분"), item(3, 5), item(4, 2)] },
    { id: 2, date: "2026-12-02", items: [item(1, 5), item(2, null), item(5, null, null, false), item(9, 4)] },
  ],
} as never;

describe("favorites", () => {
  it("다녀온 곳만 별점 순 — 숙소·별로였던 곳은 빼고, 여러 번 간 곳은 합침", () => {
    expect(favorites(trip).map((f) => [f.place.name, f.rating, f.times])).toEqual([["라멘집", 5, 2], ["카페", 4, 1], ["공원", null, 1]]);
  });
  it("분류별로 묶은 글 — 메모는 켤 때만", () => {
    const picks = favorites(trip);
    const url = "https://www.google.com/maps/search/?api=1&query=34.6%2C135.5";
    expect(recommendText("오사카", picks, true)).toBe(`오사카 — 좋았던 곳\n\n[먹을 곳]\n• 라멘집 ★★★★★ (2번 감)\n  웨이팅 / 30분\n  ${url}\n\n[카페]\n• 카페 ★★★★\n  주소\n\n[가 볼 곳]\n• 공원\n  ${url}`);
    expect(recommendText("오사카", picks, false).includes("웨이팅")).toBe(false);
  });
});
