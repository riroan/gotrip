import { describe, it } from "node:test";
import { expect } from "./expect";
import { climateCityOf, climateCityIn, climateCityOn, climateFor } from "@/lib/climate";
import { seasonTipsFor } from "@/lib/local-guide";

const trip = (title: string, places: { lat: number; lng: number; category: string | null }[] = [], timezone = "Asia/Tokyo") => ({ title, timezone, places });

describe("도시별 평년 기온", () => {
  it("열두 달 다 있고 낮이 아침보다 높음", () => {
    for (const city of ["도쿄", "오사카", "교토", "후쿠오카", "나고야", "삿포로", "나하"])
      for (let m = 1; m <= 12; m++) {
        const c = climateFor(city, m)!;
        expect(c.max > c.min && c.wear.length > 0).toBe(true);
      }
    expect(climateFor(null, 1)).toBe(null);
  });
  it("여행이 있는 도시 — 숙소, 이름, 장소 순", () => {
    expect(climateCityOf(trip("삿포로 한 달 살기"))).toBe("삿포로");
    expect(climateCityOf(trip("봄 여행"))).toBe("도쿄");
    expect(climateCityOf(trip("봄 여행", [{ lat: 33.59, lng: 130.4, category: "stay" }]))).toBe("후쿠오카");
    // 이름은 오사카, 담아 둔 곳은 교토 → 오사카
    expect(climateCityOf(trip("오사카 한 달", [{ lat: 35.0, lng: 135.77, category: "sight" }]))).toBe("오사카");
    // 가고시마 — 아는 도시에서 멀면 도쿄 기온을 보여 주지 않음
    expect(climateCityOf(trip("남쪽", [{ lat: 31.6, lng: 130.55, category: "stay" }]))).toBe(null);
    expect(climateCityOf(trip("타이베이", [], "Asia/Taipei"))).toBe(null);
  });
  it("도중에 도시를 옮기면 그 밤 숙소 쪽", () => {
    const place = (id: number, name: string, lat: number, lng: number) => ({ id, name, lat, lng, category: "stay" });
    const stay = (title: string, from: string, to: string) => ({ kind: "stay", title, startAt: `${from}T15:00:00.000Z`, endAt: `${to}T10:00:00.000Z`, localTime: true });
    const t = {
      title: "도쿄·교토 한 달", timezone: "Asia/Tokyo", days: [],
      places: [place(1, "긴시초 집", 35.6967, 139.814), place(2, "교토 집", 34.9858, 135.7588), place(3, "가고시마 집", 31.6, 130.55)],
      bookings: [stay("긴시초 집", "2026-12-10", "2026-12-25"), stay("교토 집", "2026-12-25", "2027-01-05"), stay("가고시마 집", "2027-01-05", "2027-01-08")],
    };
    expect(["2026-12-24", "2026-12-25", "2027-01-06", undefined].map((d) => climateCityOn(t, d))).toEqual(["도쿄", "교토", null, "도쿄"]);
    const days = Array.from({ length: 27 }, (_, i) => ({ date: new Date(Date.UTC(2026, 11, 10 + i)).toISOString(), items: [] }));
    expect([12, 1].map((m) => climateCityIn({ ...t, days }, m))).toEqual(["도쿄", "교토"]);
  });
  it("삿포로 3월은 겨울 — 벚꽃 안내 대신 빙판", () => {
    expect(climateFor("삿포로", 3)!.wear).toContain("패딩");
    expect(seasonTipsFor("Asia/Tokyo", [3], "삿포로")[0].text.includes("가와즈자쿠라")).toBe(false);
    expect(seasonTipsFor("Asia/Tokyo", [3], "도쿄")[0].text).toContain("가와즈자쿠라");
  });
});
