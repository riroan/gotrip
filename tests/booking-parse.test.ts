import { describe, it } from "node:test";
import { expect } from "./expect";
import { parseBookingText } from "@/lib/booking-parse";

describe("parseBookingText", () => {
  it("keeps the checkout of a stay that crosses the new year (explicit years)", () => {
    const r = parseBookingText(
      "호텔 난바 오리엔탈\n체크인: 2026년 12월 5일 (토) 15:00 이후\n체크아웃: 2027년 1월 3일 (일) 10:00 이전",
      2026,
    );
    expect(r.start).toBe("2026-12-05T15:00");
    expect(r.end).toBe("2027-01-03T10:00");
  });
  it("rolls a year-less January date into next year after December", () => {
    const r = parseBookingText("체크인 12월 5일(토) 오후 4:00\n체크아웃 1월 3일(일) 오전 11:00\n확인 코드 HMABCD1234", 2026);
    expect(r.kind).toBe("stay");
    expect(r.code).toBe("HMABCD1234");
    expect(r.end).toBe("2027-01-03T11:00");
  });
  it("does not push an earlier same-season date into next year", () => {
    const r = parseBookingText("호텔 A\n체크인 12월 5일\n12월 3일까지 무료 취소", 2026);
    expect(r.start).toBe("2026-12-05T15:00");
    expect(r.end).toBe(undefined);
  });
  it("reads a Japanese shinkansen ticket", () => {
    const r = parseBookingText("のぞみ 21号 新大阪 12月20日 10:03発 → 東京 12:33着 7号車 5番A席", 2026);
    expect(r.kind).toBe("transport");
    expect(r.title).toBe("のぞみ 21号");
    expect(r.notes).toBe("7호차 5A");
    expect(r.start).toBe("2026-12-20T10:03");
    expect(r.end).toBe("2026-12-20T12:33");
  });
  it("takes the route from airport codes in parentheses", () => {
    const r = parseBookingText("[제주항공] 예약번호 ABC123 7C1302 인천(ICN) 12월 5일 08:00 → 오사카/간사이(KIX) 12월 5일 09:50", 2026);
    expect(r.kind).toBe("flight");
    expect(r.title).toBe("ICN → KIX");
    expect(r.code).toBe("7C1302");
  });
});

describe("parseBookingText anchor", () => {
  it("puts a lone January return flight after a December trip start", () => {
    const r = parseBookingText("7C1301 KIX → ICN 1월 3일 12:00 - 14:00", 2026, "2026-12-05");
    expect(r.start).toBe("2027-01-03T12:00");
  });
  it("keeps dates near the trip start as they are", () => {
    const r = parseBookingText("7C1302 ICN → KIX 12월 5일 08:00 - 09:50", 2026, "2026-12-05");
    expect(r.start).toBe("2026-12-05T08:00");
  });
});
