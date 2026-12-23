import { describe, it } from "node:test";
import { expect } from "./expect";
import { climateCityOf, climateFor } from "@/lib/climate";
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
  it("삿포로 3월은 겨울 — 벚꽃 안내 대신 빙판", () => {
    expect(climateFor("삿포로", 3)!.wear).toContain("패딩");
    expect(seasonTipsFor("Asia/Tokyo", [3], "삿포로")[0].text.includes("가와즈자쿠라")).toBe(false);
    expect(seasonTipsFor("Asia/Tokyo", [3], "도쿄")[0].text).toContain("가와즈자쿠라");
  });
});
