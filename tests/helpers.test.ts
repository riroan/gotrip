import { describe, it } from "node:test";
import { expect } from "./expect";
import { tripStatus, todayDayIndex, parseRecord, parseSpot, parseTripTab, timezoneCity } from "@/lib/trip-helpers";
import { formatKm, haversineKm, walkMinutes } from "@/lib/geo";
import { footprint } from "@/lib/footprint";
import { inOneCurrency, tripStats } from "@/lib/trip-stats";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { bookingIsoToInput, formatBookingEnd, formatBookingTime, wallClockToIso } from "@/lib/booking-time";
import { guessNights, guessTimeZone } from "@/lib/timezone";
import { nextSteps, prepTimeline } from "@/lib/pretrip-timeline";
import { holidayOn, holidaysIn } from "@/lib/holidays";
import { localGuideFor } from "@/lib/local-guide";
import { seasonTipsFor } from "@/lib/season-tips";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";

describe("tripStatus", () => {
  // 2026-12-07 15:30Z = 서울 12-08 00:30, 파리 12-07 16:30
  const now = new Date("2026-12-07T15:30:00Z");
  it("uses the trip timezone for today", () => {
    expect(tripStatus("2026-12-08T00:00:00Z", "2026-12-10T00:00:00Z", "Asia/Seoul", now)).toEqual({
      kind: "ongoing",
      dayNumber: 1,
      totalDays: 3,
    });
    expect(tripStatus("2026-12-08T00:00:00Z", "2026-12-10T00:00:00Z", "Europe/Paris", now)).toEqual({
      kind: "upcoming",
      daysUntil: 1,
    });
  });
  it("detects past trips", () => {
    expect(tripStatus("2026-11-01T00:00:00Z", "2026-11-03T00:00:00Z", "Asia/Tokyo", now).kind).toBe("past");
  });
});

describe("todayDayIndex / parseTripTab", () => {
  it("finds today's day by trip timezone", () => {
    const days = ["2026-12-06", "2026-12-07", "2026-12-08"].map((d, i) => ({
      id: i,
      date: `${d}T00:00:00.000Z`,
      order: i,
      notes: null,
      items: [],
    }));
    // todayDayIndex 는 현재 시각 기준 — 존재하지 않는 timezone 은 -1
    expect(todayDayIndex(days, "Not/AZone")).toBe(-1);
  });
  it("validates tab values", () => {
    expect(parseTripTab("today")).toBe("today");
    expect(parseTripTab("nope")).toBeNull();
    expect(parseTripTab(undefined)).toBeNull();
  });
});

describe("geo", () => {
  it("computes straight-line distance", () => {
    // 신주쿠역 → 시부야역 약 3.3km
    const km = haversineKm({ lat: 35.6896, lng: 139.7006 }, { lat: 35.658, lng: 139.7016 })!;
    expect(km).toBeGreaterThan(3.3);
    expect(km).toBeLessThan(3.7);
    expect(haversineKm({ lat: null, lng: 1 }, { lat: 1, lng: 1 })).toBeNull();
  });
  it("formats and estimates walking", () => {
    expect(formatKm(0.351)).toBe("350m");
    expect(formatKm(0.998)).toBe("1.0km"); // "1000m" 아님
    expect(formatKm(1.84)).toBe("1.8km");
    expect(formatKm(12.4)).toBe("12km");
    expect(walkMinutes(0.35)).toBe(5);
    expect(walkMinutes(3)).toBeNull();
  });
});

describe("place labels", () => {
  it("prefers alias and avoids repeating address", () => {
    const addr = "東京都新宿区新宿3丁目";
    expect(placeLabel({ name: addr, alias: "우리 숙소", address: addr })).toBe("우리 숙소");
    expect(placeSubLabel({ name: addr, alias: "우리 숙소", address: addr })).toBe("新宿区新宿3丁目");
    expect(placeSubLabel({ name: "Hotel X", alias: "숙소", address: addr })).toBe("Hotel X");
    expect(placeSubLabel({ name: addr, alias: null, address: addr })).toBeNull();
    expect(placeLabel({ name: "Ichiran", alias: "  ", address: null })).toBe("Ichiran");
  });
});

describe("booking wall-clock time", () => {
  it("round-trips the printed local time regardless of device timezone", () => {
    const iso = wallClockToIso("2026-12-24T14:05");
    expect(iso).toBe("2026-12-24T14:05:00.000Z");
    expect(bookingIsoToInput(iso, true)).toBe("2026-12-24T14:05");
    expect(formatBookingTime(iso, true)).toBe("12.24 14:05");
    // 같은 날 끝나면 시각만, 넘어가면 날짜까지
    expect(formatBookingEnd("2027-12-24T14:05:00.000Z", "2027-12-24T16:00:00.000Z", true)).toBe("16:00");
    expect(formatBookingEnd("2027-12-24T22:00:00.000Z", "2027-12-25T06:00:00.000Z", true)).toBe("12.25 06:00");
  });
});

describe("rate limit", () => {
  it("limits after N failures within the window and resets", () => {
    const k = "test:ip";
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) rateLimitHit(k, 600_000, t0);
    expect(rateLimitStatus(k, 10, t0).limited).toBe(false);
    rateLimitHit(k, 600_000, t0);
    expect(rateLimitStatus(k, 10, t0 + 1000).limited).toBe(true);
    expect(rateLimitStatus(k, 10, t0 + 600_001).limited).toBe(false);
    rateLimitReset(k);
    expect(rateLimitStatus(k, 10, t0).limited).toBe(false);
  });
});

import { bookingEventsOn } from "@/lib/booking-time";

describe("bookingEventsOn", () => {
  it("lists departures, arrivals, check-ins and check-outs for a date in time order", () => {
    const B = (kind: string, start: string, end: string | null) => ({
      kind,
      startAt: `${start}:00.000Z`,
      endAt: end ? `${end}:00.000Z` : null,
      localTime: true,
    });
    const flight = B("flight", "2026-12-07T10:00", "2026-12-07T12:30");
    const hotel = B("stay", "2026-12-07T15:00", "2026-12-10T11:00");
    const oldHotel = B("stay", "2026-12-04T15:00", "2026-12-07T11:00");
    const train = B("transport", "2026-12-08T09:00", null);
    const events = bookingEventsOn([flight, hotel, oldHotel, train], "2026-12-07");
    expect(events.map((e) => `${e.time} ${e.label}`)).toEqual([
      "10:00 출발",
      "11:00 체크아웃",
      "12:30 도착",
      "15:00 체크인",
    ]);
  });
  it("shows a restaurant/activity reservation by its start time only", () => {
    const sushi = { kind: "activity", startAt: "2026-12-07T19:00:00.000Z", endAt: "2026-12-07T21:00:00.000Z", localTime: true };
    expect(bookingEventsOn([sushi], "2026-12-07").map((e) => `${e.time} ${e.label}`)).toEqual(["19:00 예약"]);
  });
});

import { reservedFor } from "@/lib/booking-time";

describe("reservedFor", () => {
  it("matches an activity booking to a place by name or alias", () => {
    const b = [{ kind: "activity", title: "鮨 さいとう" }, { kind: "transport", title: "시부야 스카이" }];
    expect(reservedFor(b, ["鮨さいとう", null])).toBe(true);
    expect(reservedFor(b, ["Sushi Saito", "鮨 さいとう 六本木"])).toBe(true);
    expect(reservedFor(b, ["시부야 스카이"])).toBe(false); // 교통 예약은 아님
    expect(reservedFor(b, ["팀랩"])).toBe(false);
  });
});

import { pickItemsToImport } from "@/lib/checklist-import";

describe("pickItemsToImport", () => {
  it("skips items already present (case/space-insensitive) and duplicates", () => {
    const existing = [{ text: "여권", category: null }];
    const source = [
      { text: " 여권 ", category: null },
      { text: "충전기", category: "전자" },
      { text: "eSIM  설치", category: null },
      { text: "esim 설치", category: null },
      { text: "  ", category: null },
    ];
    expect(pickItemsToImport(existing, source).map((i) => i.text)).toEqual(["충전기", "eSIM  설치"]);
  });
});

import { offsetMinutes } from "@/app/(app)/trips/[id]/local-clock";

describe("offsetMinutes", () => {
  it("handles DST and half-hour zones", () => {
    const winter = new Date("2026-12-08T06:00:00Z");
    const summer = new Date("2026-07-08T06:00:00Z");
    expect(offsetMinutes("Asia/Seoul", winter)).toBe(540);
    expect(offsetMinutes("Europe/Paris", winter)).toBe(60);
    expect(offsetMinutes("Europe/Paris", summer)).toBe(120);
    expect(offsetMinutes("Asia/Kolkata", winter)).toBe(330);
    expect(offsetMinutes("America/Los_Angeles", winter)).toBe(-480);
  });
});

import { optimizeRoute, routeLengthKm } from "@/lib/route-order";

describe("optimizeRoute", () => {
  const pos = (p: { lat: number | null; lng: number | null }) => p;
  it("keeps the first stop and shortens a zig-zag route", () => {
    // 일직선 위 점들을 지그재그 순서로
    const pts = [0, 4, 1, 3, 2].map((x, i) => ({ id: i, lat: 35, lng: 139 + x * 0.01 }));
    const out = optimizeRoute(pts, pos);
    expect(out[0].id).toBe(0);
    expect(out.map((p) => p.lng)).toEqual([139, 139.01, 139.02, 139.03, 139.04]);
    expect(routeLengthKm(out, pos)).toBeLessThan(routeLengthKm(pts, pos));
  });
  it("moves items without coordinates to the end and leaves short lists alone", () => {
    const pts = [
      { id: 0, lat: 35, lng: 139 },
      { id: 1, lat: null, lng: null },
      { id: 2, lat: 35, lng: 139.02 },
      { id: 3, lat: 35, lng: 139.01 },
    ];
    expect(optimizeRoute(pts, pos).map((p) => p.id)).toEqual([0, 3, 2, 1]);
    expect(optimizeRoute(pts.slice(0, 2), pos).map((p) => p.id)).toEqual([0, 1]);
  });
});

import { isValidTimeZone } from "@/lib/timezone";

describe("isValidTimeZone", () => {
  it("accepts IANA zones and rejects typos", () => {
    expect(isValidTimeZone("Asia/Tokyo")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Asia/Tokio")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});

import { isBookingPast } from "@/lib/booking-time";

describe("isBookingPast", () => {
  const now = new Date("2026-12-08T06:00:00Z"); // 도쿄 15:00
  const B = (start: string, end: string | null) => ({
    kind: "flight",
    startAt: `${start}:00.000Z`,
    endAt: end ? `${end}:00.000Z` : null,
    localTime: true,
  });
  it("compares wall-clock times in the trip timezone", () => {
    expect(isBookingPast(B("2026-12-08T10:00", "2026-12-08T14:30"), "Asia/Tokyo", now)).toBe(true);
    expect(isBookingPast(B("2026-12-08T10:00", "2026-12-08T15:30"), "Asia/Tokyo", now)).toBe(false);
    expect(isBookingPast(B("2026-12-08T14:00", null), "Asia/Tokyo", now)).toBe(true);
  });
});

import { tripToText } from "@/lib/trip-share";

describe("tripToText", () => {
  it("formats days with times and labels, skipping empty days", () => {
    const trip = {
      id: 1, title: "도쿄", startDate: "2026-12-06T00:00:00.000Z", endDate: "2026-12-07T00:00:00.000Z",
      timezone: "Asia/Tokyo", coverColor: null, shareToken: null, budgetAmount: null, budgetCurrency: null, notes: null, checklists: [], bookings: [], expenses: [],
      places: [
        { id: 1, name: "addr", alias: "숙소", address: "addr", lat: null, lng: null, category: null, link: null, notes: null, googlePlaceId: null },
        { id: 2, name: "Ichiran", alias: null, address: null, lat: null, lng: null, category: null, link: null, notes: null, googlePlaceId: null },
      ],
      days: [
        { id: 1, date: "2026-12-06T00:00:00.000Z", order: 0, notes: null, items: [
          { id: 1, placeId: 1, order: 0, startTime: "09:00", durationMin: null, memo: null, visitedAt: null, rating: null },
          { id: 2, placeId: 2, order: 1, startTime: null, durationMin: null, memo: null, visitedAt: null, rating: null },
        ] },
        { id: 2, date: "2026-12-07T00:00:00.000Z", order: 1, notes: null, items: [] },
      ],
    };
    expect(tripToText(trip)).toBe("도쿄 (12.6 일 – 12.7 월)\n\n[Day 1 · 12.6 일]\n09:00 숙소\n· Ichiran");
    // 일정 없이 비행기만 있는 날도, 예약번호는 빼고
    const bookings = [{ id: 1, kind: "flight", title: "NRT → ICN", startAt: "2026-12-07T17:00:00.000Z", endAt: null, localTime: true, location: null, code: "ABC123", notes: null }];
    expect(tripToText({ ...trip, bookings }).split("\n\n")[2]).toBe("[Day 2 · 12.7 월]\n17:00 [출발] NRT → ICN");
  });
});

import { mergeByTime, outOfOrderIds, sortByTime } from "@/lib/time-order";

describe("time order", () => {
  it("옮겨 온 것은 시각 자리에, 시각이 없으면 맨 앞에 — 있던 순서는 그대로", () => {
    const at = (id: number, startTime: string | null) => ({ id, startTime });
    const got = mergeByTime([at(1, "13:00"), at(2, null), at(3, "16:00")], [at(4, "10:00"), at(5, null), at(6, "14:00")]);
    expect(got.map((x) => x.id)).toEqual([2, 4, 5, 1, 6, 3]);
  });
  const items = [
    { id: 1, startTime: "09:00" },
    { id: 2, startTime: null },
    { id: 3, startTime: "15:00" },
    { id: 4, startTime: "14:00" },
    { id: 5, startTime: null },
    { id: 6, startTime: "16:00" },
  ];
  it("flags items earlier than the previous timed item", () => {
    expect([...outOfOrderIds(items)]).toEqual([4]);
  });
  it("sorts timed items while keeping untimed items in place", () => {
    expect(sortByTime(items).map((i) => i.id)).toEqual([1, 2, 4, 3, 5, 6]);
    expect(outOfOrderIds(sortByTime(items)).size).toBe(0);
  });
});

import { addMinutes } from "@/lib/time-order";

describe("addMinutes", () => {
  it("adds and wraps past midnight", () => {
    expect(addMinutes("09:00", 90)).toBe("10:30");
    expect(addMinutes("23:30", 45)).toBe("00:15");
    expect(addMinutes("bad", 10)).toBeNull();
  });
});

import { searchBias, tzCenter } from "@/lib/search-bias";

describe("searchBias", () => {
  it("uses the bounds of existing places, else the timezone city", () => {
    const b = searchBias([{ lat: 35.69, lng: 139.7 }, { lat: 35.71, lng: 139.81 }, { lat: null, lng: null }], "Asia/Tokyo")!;
    expect(b.north).toBeGreaterThan(35.71);
    expect(b.south).toBeLessThan(35.69);
    expect(b.east).toBeGreaterThan(139.81);
    expect(searchBias([], "Europe/Paris")!.north).toBeGreaterThan(48.85);
    expect(searchBias([], "Nowhere/Unknown")).toBeNull();
  });
});

import { minutesUntilStart, formatCountdown } from "@/lib/booking-time";

describe("booking countdown", () => {
  const now = new Date("2026-12-08T06:00:00Z"); // 도쿄 15:00
  const B = (start: string) => ({ kind: "flight", startAt: `${start}:00.000Z`, endAt: null, localTime: true });
  it("counts minutes until start in trip wall clock", () => {
    expect(minutesUntilStart(B("2026-12-08T16:30"), "Asia/Tokyo", now)).toBe(90);
    expect(minutesUntilStart(B("2026-12-10T18:00"), "Asia/Tokyo", now)).toBe(2 * 1440 + 180);
    expect(minutesUntilStart(B("2026-12-08T14:00"), "Asia/Tokyo", now)).toBeNull();
  });
  it("formats", () => {
    expect(formatCountdown(45)).toBe("45분");
    expect(formatCountdown(90)).toBe("1시간 30분");
    expect(formatCountdown(2 * 1440 + 180)).toBe("2일 3시간");
    expect(formatCountdown(93 * 1440 + 23 * 60)).toBe("94일");
  });
});

import { suggestStartTime } from "@/lib/time-order";

describe("suggestStartTime", () => {
  it("adds duration and travel, rounds up to 5 minutes", () => {
    expect(suggestStartTime({ startTime: "09:00", durationMin: 90 }, 13)).toBe("10:45");
    expect(suggestStartTime({ startTime: "09:00", durationMin: null }, null)).toBe("10:20");
    expect(suggestStartTime({ startTime: null, durationMin: 30 }, 5)).toBeNull();
    expect(suggestStartTime(undefined, 5)).toBeNull();
    // 밤 11시 일정 다음은 자정을 넘김 — "00:20" 을 권하면 그날 맨 앞으로 감
    expect(suggestStartTime({ startTime: "23:00", durationMin: 60 }, 20)).toBeNull();
  });
});

import { daySpan } from "@/lib/time-order";

describe("daySpan", () => {
  it("spans first start to last end", () => {
    expect(daySpan([{ startTime: "09:00", durationMin: 60 }, { startTime: null, durationMin: null }, { startTime: "17:30", durationMin: 60 }])).toBe("09:00–18:30");
    expect(daySpan([{ startTime: "10:00", durationMin: null }])).toBe("10:00");
    expect(daySpan([{ startTime: null, durationMin: 30 }])).toBeNull();
  });
});

import { parseMapsUrl, isAllowedMapsUrl, looksLikeMapsUrl } from "@/lib/maps-url";

describe("maps url parsing", () => {
  it("reads place name and precise coordinates", () => {
    const u =
      "https://www.google.com/maps/place/Ichiran+Shinjuku/@35.69,139.70,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x1!8m2!3d35.6929!4d139.7016!16s";
    expect(parseMapsUrl(u)).toEqual({ name: "Ichiran Shinjuku", lat: 35.6929, lng: 139.7016 });
  });
  it("handles encoded Korean names, center-only coords, q params and consent wrapper", () => {
    expect(parseMapsUrl("https://www.google.com/maps/place/%EC%9D%B4%EC%B9%98%EB%9E%80/@35.1,139.2,15z")).toEqual({
      name: "이치란",
      lat: 35.1,
      lng: 139.2,
    });
    expect(parseMapsUrl("https://maps.google.com/maps?q=35.5,139.5")).toEqual({ name: null, lat: 35.5, lng: 139.5 });
    expect(parseMapsUrl("https://www.google.com/maps/search/?api=1&query=Tokyo+Tower")!.name).toBe("Tokyo Tower");
    const wrapped = "https://consent.google.com/m?continue=" + encodeURIComponent("https://www.google.com/maps/place/Senso-ji/@35.7148,139.7967,17z");
    expect(parseMapsUrl(wrapped)!.name).toBe("Senso-ji");
    expect(parseMapsUrl("https://example.com/maps/place/x")).toBeNull();
    // 폰 앱 공유 링크가 풀린 모양 — /maps 없이 이름, 주소가 한 칸에
    expect(parseMapsUrl("https://maps.google.com?q=Ichiran+Dotonbori,+7-18+Soemoncho,+Osaka&ftid=0x6000:0x1")).toEqual({ name: "Ichiran Dotonbori", lat: null, lng: null, address: "7-18 Soemoncho, Osaka" });
    expect(parseMapsUrl("https://www.google.co.jp/maps/place/100%果汁/@34.6,135.5,17z")).toEqual({ name: "100%果汁", lat: 34.6, lng: 135.5 });
  });
  it("only allows google maps hosts over https", () => {
    expect(isAllowedMapsUrl("https://maps.app.goo.gl/abc")).toBe(true);
    expect(isAllowedMapsUrl("http://maps.app.goo.gl/abc")).toBe(false);
    expect(isAllowedMapsUrl("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedMapsUrl("https://evil.com/maps.app.goo.gl")).toBe(false);
    expect(looksLikeMapsUrl("이거 봐 https://maps.app.goo.gl/AbC12")).toBe(true);
    expect(looksLikeMapsUrl("이치란")).toBe(false);
  });
});

import { defaultCurrency, formatMoney, totalsByCurrency } from "@/lib/money";

describe("money", () => {
  it("guesses currency from timezone", () => {
    expect(defaultCurrency("Asia/Tokyo")).toBe("JPY");
    expect(defaultCurrency("Europe/Rome")).toBe("EUR");
    expect(defaultCurrency("America/Chicago")).toBe("USD");
    expect(defaultCurrency("Africa/Cairo")).toBe("KRW");
  });
  it("sums per currency without mixing", () => {
    expect(
      totalsByCurrency([
        { amount: 1200, currency: "JPY" },
        { amount: 10000, currency: "KRW" },
        { amount: 800, currency: "JPY" },
      ]),
    ).toEqual([["JPY", 2000], ["KRW", 10000]]); // 기록이 많은 통화 먼저
  });
  it("formats", () => {
    expect(formatMoney(1200, "JPY")).toBe("¥1,200");
    expect(formatMoney(-1200, "JPY")).toBe("\u2212¥1,200"); // 줄바꿈 안 되는 빼기 기호
    expect(formatMoney(1200, "CNY")).toBe("CN¥1,200.00");
    expect(formatMoney(12.5, "USD")).toContain("12.5");
  });
});

import { expenseSummaryText } from "@/lib/money";

describe("expenseSummaryText", () => {
  it("출발 전에 낸 돈은 한 줄로, 주차는 여행 첫 기록부터", () => {
    const daily = Array.from({ length: 12 }, (_, i) => ({ amount: 1000, currency: "JPY", spentOn: `2027-03-${String(5 + i).padStart(2, "0")}T00:00:00.000Z` }));
    const t = expenseSummaryText("도쿄", [{ amount: 400000, currency: "KRW", spentOn: "2026-12-23T00:00:00.000Z" }, ...daily], 1, (d) => d.slice(5), "2027-03-05T00:00:00.000Z");
    const lines = t.split("\n");
    expect(lines[1].indexOf("12,000") < lines[1].indexOf("400,000")).toBe(true); // 기록이 많은 엔화 먼저
    expect(lines[3]).toContain("출발 전");
    expect(lines[4]).toContain("1주차 03-05–03-11");
    expect(lines.length).toBe(6);
  });
  it("includes totals, per-person and per-day lines", () => {
    const t = expenseSummaryText(
      "도쿄",
      [
        { amount: 1200, currency: "JPY", spentOn: "2026-12-09T00:00:00.000Z" },
        { amount: 3000, currency: "JPY", spentOn: "2026-12-10T00:00:00.000Z" },
      ],
      2,
      (d) => d.slice(5),
    );
    expect(t.split("\n")[0]).toBe("도쿄 경비");
    expect(t).toContain("4,200");
    expect(t).toContain("2명 → 1인당");
    expect(t).toContain("12-10");
  });
});

import { isOutdoor, isSunny, isWet, parseDaily, rainWindows, weatherInfo, roundCoord } from "@/lib/weather";

describe("weather", () => {
  it("maps codes and parses daily forecast", () => {
    expect(weatherInfo(0).label).toBe("맑음");
    expect(weatherInfo(63).emoji).toBe("🌧️");
    expect(roundCoord(35.6929)).toBe(35.7);
    expect(
      parseDaily({
        time: ["2026-12-09", "2026-12-10"],
        weather_code: [0, 61],
        temperature_2m_max: [12.4, 9.6],
        temperature_2m_min: [3.5, 5.1],
      }),
    ).toEqual({
      "2026-12-09": { emoji: "☀️", label: "맑음", max: 12, min: 4 },
      "2026-12-10": { emoji: "🌧️", label: "비", max: 10, min: 5 },
    });
    expect(
      parseDaily({
        time: ["2027-03-20"],
        weather_code: [0],
        temperature_2m_max: [15],
        temperature_2m_min: [6],
        sunset: ["2027-03-20T17:53"],
      })["2027-03-20"].sunset,
    ).toBe("17:53");
    expect(
      rainWindows({
        time: ["2027-03-20T05:00", "2027-03-20T14:00", "2027-03-20T15:00", "2027-03-20T18:00", "2027-03-20T23:00", "2027-03-21T09:00"],
        precipitation_probability: [90, 40, 70, 80, 90, null],
      }),
    ).toEqual({ "2027-03-20": { from: 15, to: 18 } });
    expect(isWet({ ...weatherInfo(53), max: 9, min: 5 })).toBe(true);
    expect(isSunny({ ...weatherInfo(1), max: 15, min: 6 })).toBe(true);
    expect(isWet(undefined)).toBe(false);
    expect(isOutdoor({ name: "요요기 공원" })).toBe(true);
    expect(isOutdoor({ name: "메구로강" })).toBe(true);
    expect(isOutdoor({ name: "千鳥ヶ淵緑道" })).toBe(true);
    expect(isOutdoor({ name: "이치란 라멘", alias: "강남 맛집" })).toBe(false);
    expect(isOutdoor({ name: "Shinjuku Gyoen", alias: "garden" })).toBe(true);
    // 벚꽃 명소 카드로 담는 곳들
    for (const name of ["치도리가후치", "신주쿠 교엔", "철학의 길", "아라시야마", "마루야마 공원"]) expect(isOutdoor({ name })).toBe(true);
    expect(isOutdoor({ name: "도쿄 라멘 거리" })).toBe(false);
  });
});

import { bookingsToIcs, foldLine, escapeIcs } from "@/lib/ics";

describe("ics", () => {
  it("builds floating-time events with alarms", () => {
    const ics = bookingsToIcs("도쿄", [
      { id: 1, kind: "flight", title: "KE703", startAt: "2026-12-09T10:00:00.000Z", endAt: "2026-12-09T12:30:00.000Z", localTime: true, location: "ICN → NRT", code: "AB12", notes: null },
      { id: 2, kind: "stay", title: "신주쿠 호텔", startAt: "2026-12-09T15:00:00.000Z", endAt: null, localTime: false, location: null, code: null, notes: null },
    ], new Date("2026-12-01T00:00:00Z"));
    expect(ics).toContain("DTSTART:20261209T100000\r\n");
    expect(ics).toContain("DTEND:20261209T123000\r\n");
    expect(ics).toContain("DTSTART:20261209T150000Z\r\n");
    expect(ics).toContain("DTEND:20261209T160000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT4H");
    // 숙소는 체크인·체크아웃 따로, 체크아웃 알림은 전날 저녁 8시
    const stay = bookingsToIcs("오사카", [{ id: 9, kind: "stay", title: "난바 집", startAt: "2026-12-05T15:00:00.000Z", endAt: "2027-01-03T10:30:00.000Z", localTime: true, location: null, code: null, notes: null }]);
    expect(stay).toContain("DTSTART:20261205T150000\r\nDTEND:20261205T160000\r\nSUMMARY:🏨 체크인 난바 집\r\n");
    expect(stay).toContain("DTSTART:20270103T103000\r\nDTEND:20270103T110000\r\nSUMMARY:🏨 체크아웃 난바 집\r\n");
    expect(stay).toContain("TRIGGER:-PT870M");
    expect(ics).toContain("DESCRIPTION:예약번호: AB12");
    expect(ics.split("BEGIN:VALARM").length).toBe(2);
    const withOpens = bookingsToIcs("도쿄", [], new Date("2026-12-01T00:00:00Z"), [{ id: 7, title: "지브리 미술관", date: "2027-02-28" }]);
    expect(withOpens).toContain("DTSTART;VALUE=DATE:20270228\r\n");
    expect(withOpens).toContain("DTEND;VALUE=DATE:20270301\r\n");
    expect(withOpens).toContain("TRIGGER:PT9H");
    expect(escapeIcs("a,b;c\nd")).toBe("a\\,b\\;c\\nd");
    const folded = foldLine("SUMMARY:" + "가".repeat(40));
    expect(folded.split("\r\n ").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(folded.replace(/\r\n /g, "")).toBe("SUMMARY:" + "가".repeat(40));
  });
});

import { totalInKrw, invertRates } from "@/lib/fx";

describe("fx", () => {
  it("converts totals to KRW only when every currency is known", () => {
    const rates = invertRates({ JPY: 0.1, USD: 0.00075 });
    expect(Math.round(rates.JPY)).toBe(10);
    expect(totalInKrw([["JPY", 5200], ["KRW", 3000]], rates)).toBe(55000);
    expect(totalInKrw([["JPY", 100], ["VND", 1000]], rates)).toBe(null);
  });
});

import { placeCreateSchema } from "@/lib/schemas/place";
import { safeHttpUrl } from "@/lib/utils";

describe("link safety", () => {
  it("only accepts http(s) links", () => {
    const ok = (link: string) => placeCreateSchema.safeParse({ tripId: 1, name: "a", link }).success;
    expect(ok("https://tabelog.com/x")).toBe(true);
    expect(ok("http://a.b")).toBe(true);
    expect(ok("javascript:alert(1)")).toBe(false);
    expect(ok("data:text/html,x")).toBe(false);
    expect(ok("")).toBe(true);
    expect(safeHttpUrl("javascript:alert(1)")).toBe(null);
    expect(safeHttpUrl("https://a.com/x")).toBe("https://a.com/x");
  });
});

import { cn } from "@/lib/utils";

describe("cn", () => {
  it("keeps custom font-size and color together", () => {
    expect(cn("text-micro text-[var(--color-cyan)]")).toBe("text-micro text-[var(--color-cyan)]");
    expect(cn("text-caption", "text-micro")).toBe("text-micro");
    expect(cn("text-body-s text-sm")).toBe("text-sm");
  });
});

import { copyValueOf, isPhone } from "@/app/(app)/trips/[id]/trip-notes";

describe("trip notes copy", () => {
  it("copies the value part of 'label: value' lines", () => {
    expect(copyValueOf("와이파이: gotrip-5G / 1234abcd")).toBe("gotrip-5G / 1234abcd");
    expect(copyValueOf("숙소：+81-3-0000-0000")).toBe("+81-3-0000-0000");
    expect(copyValueOf("https://example.com/a")).toBe("https://example.com/a");
    expect(copyValueOf("그냥 메모")).toBe("그냥 메모");
    expect(isPhone("+81-3-0000-0000")).toBe(true);
    expect(isPhone("gotrip-5G / 1234abcd")).toBe(false);
    expect(isPhone("2026-12-09")).toBe(false);
  });
});

import { signSession, verifySession } from "@/lib/session";

describe("session version", () => {
  it("carries ver through the token (old tokens read as 0)", async () => {
    process.env.AUTH_SECRET ??= "test-secret-test-secret-123456";
    const t = await signSession({ sub: "1", email: "a@b.c", ver: 3 });
    expect((await verifySession(t))?.ver).toBe(3);
    const old = await signSession({ sub: "1", email: "a@b.c" });
    expect((await verifySession(old))?.ver).toBe(0);
    expect(await verifySession(t.slice(0, -2) + "xx")).toBe(null);
  });
});

import { expensesToCsv } from "@/lib/money";

describe("expense csv", () => {
  it("escapes, guards formulas and adds KRW column when rates known", () => {
    const csv = expensesToCsv(
      [
        { amount: 1200, currency: "JPY", category: "food", memo: '이치란, "라멘"', spentOn: "2026-12-10T00:00:00.000Z" },
        { amount: 3000, currency: "KRW", category: null, memo: "=HYPERLINK(1)", spentOn: "2026-12-09T00:00:00.000Z" },
      ],
      (c) => (c === "food" ? "식비" : "기타"),
      (cur) => (cur === "JPY" ? 9.3 : undefined),
    );
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(lines[0]).toBe("날짜,분류,메모,금액,통화,원화 환산");
    expect(lines[1]).toBe("2026-12-09,기타,'=HYPERLINK(1),3000,KRW,3000");
    expect(lines[2]).toBe('2026-12-10,식비,"이치란, ""라멘""",1200,JPY,11160');
    expect(expensesToCsv([], () => "")).toContain("날짜,분류,메모,금액,통화");
  });
  it("adds a payment column only when some expense is cash", () => {
    const csv = expensesToCsv(
      [
        { amount: 500, currency: "JPY", category: null, memo: null, cash: true, spentOn: "2026-12-10T00:00:00.000Z" },
        { amount: 900, currency: "JPY", category: null, memo: null, spentOn: "2026-12-11T00:00:00.000Z" },
      ],
      () => "기타",
    );
    const lines = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(lines[0]).toBe("날짜,분류,메모,금액,통화,결제");
    expect(lines[1]).toBe("2026-12-10,기타,,500,JPY,현금");
    expect(lines[2]).toBe("2026-12-11,기타,,900,JPY,카드");
  });
});

import { parseBookingText } from "@/lib/booking-parse";

describe("booking text parse", () => {
  it("reads a Korean airline itinerary", () => {
    const r = parseBookingText(
      "[대한항공] 예약이 확정되었습니다\n예약번호: ABC123\nKE 703 인천(ICN) → 나리타(NRT)\nICN → NRT\n2026년 12월 20일 10:30 출발 / 13:05 도착\n터미널 2",
      2026,
    );
    expect(r.kind).toBe("flight");
    expect(r.title).toBe("ICN → NRT");
    expect(r.code).toBe("KE703");
    expect(r.start).toBe("2026-12-20T10:30");
    expect(r.end).toBe("2026-12-20T13:05");
    expect(r.notes).toBe("예약번호 ABC123");
    expect(r.location).toBe("터미널 2");
  });
  it("reads an English hotel confirmation without times", () => {
    const r = parseBookingText(
      "Booking confirmation\nHotel Gracery Shinjuku\nCheck-in: 20 Dec 2026\nCheck-out: 23 Dec 2026\nConfirmation number: 4821-9930\nAddress: 1-19-1 Kabukicho, Shinjuku",
      2026,
    );
    expect(r.kind).toBe("stay");
    expect(r.title).toBe("Hotel Gracery Shinjuku");
    expect(r.start).toBe("2026-12-20T15:00");
    expect(r.end).toBe("2026-12-23T11:00");
    expect(r.code).toBe("4821-9930");
    expect(r.location).toBe("1-19-1 Kabukicho, Shinjuku");
  });
  it("handles 오후 times and month-day without year", () => {
    const r = parseBookingText("신칸센 노조미 12월 21일 오후 2:15 도쿄 출발", 2026);
    expect(r.kind).toBe("transport");
    expect(r.start).toBe("2026-12-21T14:15");
  });
});

describe("session iat", () => {
  it("exposes issued-at for sliding renewal", async () => {
    process.env.AUTH_SECRET ??= "test-secret-test-secret-123456";
    const t = await signSession({ sub: "1", email: "a@b.c" });
    const iat = (await verifySession(t))?.iat ?? 0;
    expect(Math.abs(iat - Date.now() / 1000) < 5).toBe(true);
  });
});

import { base32Decode, base32Encode, hotp, verifyTotp, newTotpSecret } from "@/lib/totp";

describe("totp", () => {
  it("matches RFC 4226 / 6238 test vectors", () => {
    const key = Buffer.from("12345678901234567890");
    expect(hotp(key, 0)).toBe("755224");
    expect(hotp(key, 1)).toBe("287082");
    expect(hotp(key, 9)).toBe("520489");
    // RFC 6238 T=59s → 94287082 (8자리) → 6자리 287082
    const b32 = base32Encode(key);
    expect(b32).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode(b32).toString()).toBe("12345678901234567890");
    expect(verifyTotp(b32, "287082", 59_000)).toBe(true);
    expect(verifyTotp(b32, "287 082", 59_000)).toBe(true);
    expect(verifyTotp(b32, "287082", 59_000 + 120_000)).toBe(false);
    expect(verifyTotp(b32, "abc", 59_000)).toBe(false);
    expect(newTotpSecret().length).toBe(32);
  });
});

import { budgetStatus } from "@/lib/money";

describe("budget status", () => {
  const trip = { start: "2027-04-01", end: "2027-04-30", today: "2027-04-10" };
  it("computes pace and per-day allowance for a month-long stay", () => {
    const s = budgetStatus({ amount: 300000, currency: "JPY" }, [{ amount: 120000, currency: "JPY" }], trip);
    expect(Math.round(s.pct)).toBe(40);
    expect(s.daysLeft).toBe(21); // 10일 포함 남은 날
    expect(Math.round(s.perDayLeft!)).toBe(Math.round(180000 / 21));
    expect(Math.round(s.projected!)).toBe(360000); // 10일에 12만 → 30일 36만
  });
  it("converts other currencies via KRW rates and reports unknown ones", () => {
    const s = budgetStatus(
      { amount: 3000000, currency: "KRW" },
      [{ amount: 10000, currency: "JPY" }, { amount: 50000, currency: "KRW" }, { amount: 5, currency: "XYZ" }],
      trip,
      { JPY: 9.3 },
    );
    expect(Math.round(s.spent)).toBe(143000);
    expect(s.unconverted).toEqual(["XYZ"]);
  });
  it("before the trip: no projection, all days left", () => {
    const s = budgetStatus({ amount: 100, currency: "JPY" }, [], { ...trip, today: "2027-03-01" });
    expect(s.projected).toBe(null);
    expect(s.daysLeft).toBe(30);
  });
});

describe("budget projection warm-up", () => {
  it("hides the projection for the first two days", () => {
    const t = { start: "2027-04-01", end: "2027-04-30" };
    expect(budgetStatus({ amount: 1, currency: "JPY" }, [], { ...t, today: "2027-04-02" }).projected).toBe(null);
    expect(budgetStatus({ amount: 1, currency: "JPY" }, [], { ...t, today: "2027-04-03" }).projected).toBe(0);
  });
  it("does not stretch prepaid rent (stay) across the month", () => {
    const t = { start: "2027-04-01", end: "2027-04-30", today: "2027-04-10" };
    const ex = [{ amount: 150000, currency: "JPY", category: "stay" }, { amount: 30000, currency: "JPY", category: "food" }];
    expect(Math.round(budgetStatus({ amount: 400000, currency: "JPY" }, ex, t).projected!)).toBe(240000); // 15만 + 3만×3
  });
});

import { suggestedBuyList, suggestedChecklist, suggestedChecklistGroups } from "@/lib/checklist-suggest";

describe("checklist suggestions", () => {
  it("adds Japan and long-stay items", () => {
    const short = suggestedChecklist("Asia/Tokyo", 4);
    expect(short).toContain("Visit Japan Web 등록");
    expect(short.includes("세탁 세제·세탁망")).toBe(false);
    const month = suggestedChecklist("Asia/Tokyo", 30);
    expect(month).toContain("세탁 세제·세탁망");
    expect(suggestedChecklistGroups("Asia/Tokyo", 30, [3, 4]).map((g) => g.label)).toEqual(["꼭 챙길 것", "현지에서 필요한 것", "3·4월 날씨", "오래 지낼 때"]);
    expect(suggestedChecklistGroups("Europe/Paris", 3).map((g) => g.label)).toEqual(["꼭 챙길 것"]);
    expect(suggestedChecklist("Europe/Paris", 3).includes("엔화 현금")).toBe(false);
  });
});

describe("localGuideFor", () => {
  it("returns guides only for supported destinations, with complete phrases and dialable numbers", () => {
    expect(localGuideFor("Europe/Paris")).toBe(null);
    for (const tz of ["Asia/Tokyo", "Asia/Taipei", "Asia/Bangkok", "Asia/Ho_Chi_Minh"]) {
      const g = localGuideFor(tz)!;
      expect(g.groups.length > 0).toBe(true);
      for (const p of g.groups.flatMap((x) => x.phrases)) {
        expect(Boolean(p.local && p.reading && p.ko)).toBe(true);
        for (const a of p.replies ?? []) expect(Boolean(a.local && a.reading && a.ko)).toBe(true);
      }
      for (const t of g.info.flatMap((i) => i.tel ?? [])) {
        expect(/^\+?[\d-]{3,}$/.test(t.number)).toBe(true);
      }
      // 같은 그룹 안에 중복 문장 없음 (React key)
      for (const grp of g.groups) {
        expect(new Set(grp.phrases.map((p) => p.local)).size).toBe(grp.phrases.length);
      }
      expect(new Set(g.info.map((i) => i.title)).size).toBe(g.info.length);
    }
  });
});

describe("holidayOn", () => {
  it("marks Japanese holidays, year-end and Golden Week only for Japan trips", () => {
    expect(holidayOn("Asia/Tokyo", "2027-03-22")?.name).toBe("공휴일 · 대체 휴일");
    expect(holidayOn("Asia/Tokyo", "2027-01-01")?.kind).toBe("holiday");
    expect(holidayOn("Asia/Tokyo", "2026-12-30")?.kind).toBe("season");
    expect(holidayOn("Asia/Tokyo", "2027-05-01")?.name).toContain("골든위크");
    expect(holidayOn("Asia/Tokyo", "2027-06-15")).toBe(null);
    expect(holidayOn("Asia/Tokyo", "2027-03-27")?.name).toContain("봄방학");
    expect(holidayOn("Asia/Tokyo", "2027-03-21")?.kind).toBe("holiday");
    expect(holidayOn("Asia/Tokyo", "2027-03-24")).toBe(null);
    expect(holidayOn("Asia/Tokyo", "2027-03-23")?.name).toContain("미술관"); // 춘분 연휴(일·월) 다음 화요일
    expect(holidayOn("Asia/Tokyo", "2027-02-12")).toBe(null); // 건국기념일(목) 다음 날은 아님
  });

  it("lists trip holidays with consecutive seasons merged", () => {
    const dates = Array.from({ length: 30 }, (_, i) => `2027-03-${String(i + 1).padStart(2, "0")}`);
    expect(holidaysIn("Asia/Tokyo", dates).map((h) => `${h.from}~${h.to.slice(8)} ${h.kind}`)).toEqual([
      "2027-03-21~21 holiday",
      "2027-03-22~22 holiday",
      "2027-03-23~23 season",
      "2027-03-25~30 season",
    ]);
    expect(holidayOn("Europe/Paris", "2027-01-01")).toBe(null);
  });
});

describe("prepTimeline", () => {
  it("2주 안이면 출발에 가까운 일부터, 멀면 오래된 일부터", () => {
    const first = (d: number) => nextSteps(prepTimeline("Asia/Tokyo", 30, d, [], ["flight", "stay"]), d)[0].step.text;
    expect(first(1)).toContain("짐 싸기");
    expect(first(60)).toContain("여권 만료일");
    // 숙소를 예약했으면 계약도 끝난 일
    expect(prepTimeline("Asia/Tokyo", 30, 10, [], ["stay"]).find((s) => s.step.text.includes("장기 숙소"))?.status).toBe("done");
  });
  it("orders steps by lead time and marks done/now/later", () => {
    const t = prepTimeline("Asia/Tokyo", 30, 10, [{ text: "여행자 보험", done: true }]);
    expect(t[0].step.before >= t[t.length - 1].step.before).toBe(true);
    expect(t.find((x) => x.step.text.includes("보험"))?.status).toBe("done");
    expect(t.find((x) => x.step.text.includes("Visit Japan"))?.status).toBe("now");
    expect(t.find((x) => x.step.text.includes("짐 싸기"))?.status).toBe("later");
    expect(t.some((x) => x.step.text.includes("장기 숙소"))).toBe(true);
    expect(prepTimeline("Europe/Paris", 3, 10, []).some((x) => x.step.text.includes("장기 숙소"))).toBe(false);
  });
});

describe("guessNights", () => {
  it("이름의 기간", () => {
    const cases: [string, number | null][] = [["오사카 한 달 살기", 29], ["교토 3박 4일", 3], ["도쿄 2주 살기", 13], ["후쿠오카 일주일", 6], ["삿포로 보름", 14], ["부산 여행", null], ["제주", null], ["나 홀로 도쿄", null]];
    for (const [t, n] of cases) expect([t, guessNights(t)]).toEqual([t, n]);
  });
});

describe("guessTimeZone", () => {
  it("guesses destination time zones from Korean/English trip titles", () => {
    expect(guessTimeZone("오사카 한 달 살기")).toBe("Asia/Tokyo");
    expect(guessTimeZone("다낭 가족여행")).toBe("Asia/Ho_Chi_Minh");
    expect(guessTimeZone("Taipei 3박")).toBe("Asia/Taipei");
    expect(guessTimeZone("LA 출장")).toBe("America/Los_Angeles");
    expect(guessTimeZone("플라워 클래스")).toBe(null); // 'la' 소문자는 LA 아님
    expect(guessTimeZone("주말 나들이")).toBe(null);
  });
});

import { garbageOn, parseGarbage, weekdaysIn } from "@/lib/weekday-notes";

describe("garbage schedule from notes", () => {
  const notes = [
    "와이파이: abc",
    "쓰레기 — 타는 쓰레기: 월·목",
    "쓰레기 — 안 타는 쓰레기: ",
    "쓰레기 — 캔·병·페트: 수요일",
    "ゴミ — 資源: 金",
    "쓰레기 — 병: 화 (공휴일도 수거)",
  ].join("\n");
  const rules = parseGarbage(notes);
  it("reads weekday rules and skips empty ones", () => {
    expect(rules).toEqual([
      { kind: "타는 쓰레기", days: [1, 4] },
      { kind: "캔·병·페트", days: [3] },
      { kind: "資源", days: [5] },
      { kind: "병", days: [2] },
    ]);
  });
  it("finds kinds for a date", () => {
    expect(garbageOn(rules, "2027-01-04")).toEqual(["타는 쓰레기"]); // 월
    expect(garbageOn(rules, "2027-01-06")).toEqual(["캔·병·페트"]); // 수
    expect(garbageOn(rules, "2027-01-05")).toEqual(["병"]); // 화
    expect(garbageOn(rules, "2027-01-09")).toEqual([]); // 토
    // 월 2회 — 첫째·셋째 수요일만 (2027-03-03 첫째 수, 03-10 둘째 수, 03-17 셋째 수)
    const twice = parseGarbage("쓰레기 — 안 타는 쓰레기: 첫째·셋째 수\nゴミ 不燃: 第2・第4水曜");
    expect(garbageOn(twice, "2027-03-03")).toEqual(["안 타는 쓰레기"]);
    expect(garbageOn(twice, "2027-03-10")).toEqual(["不燃"]);
    expect(garbageOn(twice, "2027-03-17")).toEqual(["안 타는 쓰레기"]);
    expect(garbageOn(twice, "2027-03-31")).toEqual([]); // 다섯째 수
  });
});

import { closedDays, closedOn } from "@/lib/weekday-notes";

describe("closedOn (place regular holiday)", () => {
  it("reads date-specific closures (임시 휴무·연말연시)", () => {
    expect(closedOn("휴무: 3/25", "2027-03-25")).toBe(true);
    expect(closedOn("휴무: 3/25", "2027-03-26")).toBe(false);
    expect(closedOn("임시휴무 3/25~27", "2027-03-27")).toBe(true);
    expect(closedOn("임시휴무 3/25~27", "2027-03-28")).toBe(false);
    expect(closedOn("휴무: 12/29-1/3", "2026-12-30")).toBe(true);
    expect(closedOn("휴무: 12/29-1/3", "2027-01-02")).toBe(true);
    expect(closedOn("휴무: 12/29-1/3", "2027-01-04")).toBe(false);
    expect(closedOn("臨時休業 3月25日", "2027-03-25")).toBe(true);
    // 날짜 뒤 요일은 그날의 요일 — 매주 휴무가 아님 (2027-04-01 은 목)
    expect(closedOn("휴무: 3/25 목", "2027-04-01")).toBe(false);
    expect(closedDays("휴무: 3/25(목)")).toEqual([]);
    // 요일 휴무와 같이 적어도 둘 다
    expect(closedOn("휴무: 월, 3/25", "2027-03-22")).toBe(true); // 월
    expect(closedOn("휴무: 월, 3/25", "2027-03-25")).toBe(true);
    expect(closedOn("휴무: 월, 3/25", "2027-03-23")).toBe(false);
    // 요일 칩을 눌러도 날짜 휴무는 남음
    expect(toggleClosedDay("휴무: 월, 3/25", 2)).toBe("휴무: 월·화, 3/25");
    expect(toggleClosedDay("휴무: 월, 3/25", 1)).toBe("휴무: 3/25");
    expect(toggleClosedDay("휴무: 월", 1)).toBe("");
    // 영업시간·셋째 주 표기는 날짜가 아님
    expect(closedOn("휴관: 월 · 관람 9.30-17.00", "2027-10-05")).toBe(false);
    expect(closedOn("휴관: 월 · 관람 9.30~10.30", "2027-10-05")).toBe(false);
    expect(closedOn("휴무: 화 · 영업: 11:00-21:00", "2027-11-21")).toBe(false);
    expect(closedOn("第2・第4火曜 定休", "2027-02-04")).toBe(false);
  });
  it("matches the weekday of the date", () => {
    expect(closedOn("라멘 맛집\n휴무: 화", "2027-01-05")).toBe(true); // 화
    expect(closedOn("휴무: 화", "2027-01-06")).toBe(false);
    expect(closedOn("定休日：水曜日", "2027-01-06")).toBe(true);
    expect(closedOn("정기휴일 월·목요일", "2027-01-07")).toBe(true);
    expect(closedOn(null, "2027-01-05")).toBe(false);
    expect(closedOn("수요일 저녁 예약", "2027-01-06")).toBe(false);
    expect(closedOn("월요일 휴무", "2027-01-04")).toBe(true); // 월
    expect(closedOn("휴무일: 화", "2027-01-03")).toBe(false); // 일요일 아님
    expect(closedOn("공휴일 휴무", "2027-01-03")).toBe(false);
    expect(closedOn("수거 안 함, 휴무 없음", "2027-01-06")).toBe(false);
    expect(closedOn("定休日：水曜日", "2027-01-03")).toBe(false); // 曜日 의 日 ≠ 일요일
    expect(closedOn("월~금 영업, 토·일 휴무", "2027-01-04")).toBe(false); // 월 — 영업일
    expect(closedOn("월~금 영업, 토·일 휴무", "2027-01-09")).toBe(true); // 토
    expect(closedOn("휴무: 월~수", "2027-01-05")).toBe(true); // 화
  });

  it("reads museum 休館 and shifts past Japanese holidays when the note says so", () => {
    expect(closedOn("月曜休館", "2027-03-01")).toBe(true); // 월
    expect(closedOn("월요일 휴관", "2027-03-22")).toBe(true); // 메모에 공휴일 규칙 없으면 그대로
    const rule = "月曜休館（祝日の場合は翌日）";
    expect(closedOn(rule, "2027-03-22")).toBe(false); // 대체휴일(월) — 엶
    expect(closedOn(rule, "2027-03-23")).toBe(true); // 대신 화요일 휴관
    expect(closedOn(rule, "2027-03-24")).toBe(false);
    expect(closedOn("휴관: 월 (공휴일이면 다음 날)", "2027-03-23")).toBe(true);
  });
});

import { isIndoor } from "@/lib/weather";

describe("isIndoor", () => {
  it("matches museums, aquariums and department stores by name", () => {
    expect(isIndoor({ name: "国立西洋美術館" })).toBe(true);
    expect(isIndoor({ name: "Sumida Aquarium" })).toBe(true);
    expect(isIndoor({ name: "이세탄 백화점" })).toBe(true);
    expect(isIndoor({ name: "우에노 공원" })).toBe(false);
    expect(isIndoor({ name: "ジブリ美術館" })).toBe(true);
    expect(isIndoor({ name: "カップヌードルミュージアム" })).toBe(true);
  });
});

import { museumMaybeClosed } from "@/lib/weekday-notes";

describe("museumMaybeClosed", () => {
  it("flags museums on Monday or the day after a Monday holiday, unless notes say otherwise", () => {
    const m = { name: "国立西洋美術館", notes: null };
    expect(museumMaybeClosed(m, "2027-03-01")).toBe(true); // 월
    expect(museumMaybeClosed({ ...m, notes: "연중무휴" }, "2027-03-01")).toBe(false);
    expect(museumMaybeClosed(m, "2027-03-22")).toBe(false); // 대체휴일(월)
    expect(museumMaybeClosed(m, "2027-03-23")).toBe(true); // 화
    expect(museumMaybeClosed({ ...m, notes: "휴무: 수" }, "2027-03-01")).toBe(false);
    expect(museumMaybeClosed({ name: "라멘집", notes: null }, "2027-03-01")).toBe(false);
  });
});

import { cashOnly, irregularClosed, reservationOpens, toggleCashOnly, toggleIrregularClosed } from "@/lib/weekday-notes";

describe("closedOn — nth weekday", () => {
  it("第2・第4火曜 closes only the 2nd and 4th Tuesday", () => {
    // 2027-03 화요일: 2, 9, 16, 23, 30
    for (const n of ["第2・第4火曜 定休", "定休日: 第2・4火曜日", "둘째·넷째 화요일 휴무", "휴무: 2·4째 주 화"]) {
      expect(closedOn(n, "2027-03-02")).toBe(false);
      expect(closedOn(n, "2027-03-09")).toBe(true);
      expect(closedOn(n, "2027-03-16")).toBe(false);
      expect(closedOn(n, "2027-03-23")).toBe(true);
      expect(closedOn(n, "2027-03-30")).toBe(false);
    }
    expect(closedOn("휴무: 화", "2027-03-02")).toBe(true);
  });
});

describe("closedDays — lists and holidays", () => {
  it("reads comma-separated days and skips parenthesised conditions", () => {
    expect(closedDays("휴무: 월, 화")).toEqual([1, 2]);
    expect(closedDays("定休日：月、火")).toEqual([1, 2]);
    expect(closedDays("월~금 영업, 토·일 휴무")).toEqual([0, 6]);
    expect(closedDays("火曜定休(祝日の場合は翌日)")).toEqual([2]);
    expect(closedDays("영업 11-21 (월 휴무)")).toEqual([1]);
    expect(closedDays("월요일 휴무일\n화요일 휴무일\n수요일 오전 11:00~오후 9:00")).toEqual([1, 2]);
    expect(closedDays("화요일 휴무, 수요일은 오후만")).toEqual([2]);
    expect(closedDays("定休日：月曜日、火曜日")).toEqual([1, 2]);
  });
  it("日・祝 定休 closes on Japanese holidays too", () => {
    // 2027-03-22 월 = 춘분 대체휴일
    expect(closedOn("日・祝 定休", "2027-03-22")).toBe(true);
    expect(closedOn("휴무: 일·공휴일", "2027-03-22")).toBe(true);
    expect(closedOn("휴무: 일, 공휴일", "2027-03-22")).toBe(true);
    expect(closedDays("휴무: 일, 공휴일")).toEqual([0]);
    expect(closedOn("휴무: 일", "2027-03-22")).toBe(false);
    expect(closedOn("火曜定休(祝日の場合は営業)", "2027-03-22")).toBe(false);
  });
});

describe("openHours — lunch/dinner on separate lines", () => {
  it("reads every hours line", () => {
    const n = "ランチ 11:30-14:00\nディナー 17:30-22:00\n定休日: 月";
    expect(openHours(n)).toEqual([
      { open: 690, close: 840 },
      { open: 1050, close: 1320 },
    ]);
    expect(outsideHours(n, "19:00")).toBe(null);
    expect(outsideHours(n, "15:30") !== null).toBe(true);
    expect(openHours("영업: 11:00-15:00\n저녁 영업: 17:00-21:00").length).toBe(2);
  });
  it("reads am/pm hours copied from Google Maps", () => {
    const want = [{ open: 660, close: 1260 }];
    expect(openHours("영업: 오전 11:00~오후 9:00")).toEqual(want);
    expect(openHours("Open 11:00 AM – 9:00 PM")).toEqual(want);
    expect(openHours("営業時間 午前11時～午後9時")).toEqual(want);
    expect(openHours("영업: 오후 6:00~오전 2:00")).toEqual([{ open: 1080, close: 1560 }]);
    expect(openHours("영업: 11:00-21:00")).toEqual(want);
  });
});

describe("toggleClosedDay — several closed lines", () => {
  it("merges them into one line so every chip can be turned off", () => {
    const n = "월요일 휴무일\n화요일 휴무일\n영업: 11:00-21:00";
    expect(toggleClosedDay(n, 2)).toBe("휴무: 월\n영업: 11:00-21:00");
    expect(toggleClosedDay(toggleClosedDay(n, 2), 1)).toBe("영업: 11:00-21:00");
    expect(toggleClosedDay(n, 3)).toBe("휴무: 월·화·수\n영업: 11:00-21:00");
  });
});

describe("openHours — per weekday", () => {
  // 2027-03-03 수, 2027-03-06 토
  it("uses the segment for that weekday", () => {
    const n = "영업: 월~금 11:00-21:00, 토·일 10:00-22:00";
    expect(openHours(n, "2027-03-03")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours(n, "2027-03-06")).toEqual([{ open: 600, close: 1320 }]);
    expect(outsideHours(n, "21:30", "2027-03-03") !== null).toBe(true);
    expect(outsideHours(n, "21:30", "2027-03-06")).toBe(null);
    expect(openHours(n).length).toBe(2); // 날짜 없이는 전부
    const jp = "営業時間 平日 11:00-21:00、土日祝 10:00-22:00";
    // 2027-01-01 은 금요일이지만 공휴일 — 祝 쪽 시간으로. 祝 를 안 적었거나 '祝 休' 면 요일대로
    expect(openHours(jp, "2027-01-01")).toEqual([{ open: 600, close: 1320 }]);
    expect(openHours("영업: 평일 11:00-21:00, 주말 10:00-22:00", "2027-01-01")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours("営業時間 月〜土 11:00-21:00 日祝休み", "2027-01-01")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours(jp, "2027-03-03")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours(jp, "2027-03-06")).toEqual([{ open: 600, close: 1320 }]);
    const ko = "영업: 평일 11-21, 주말 10-22";
    expect(openHours(ko, "2027-03-03")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours(ko, "2027-03-07")).toEqual([{ open: 600, close: 1320 }]);
    expect(openHours("営業日 11:00-20:00", "2027-03-03")).toEqual([{ open: 660, close: 1200 }]);
    // 2027-03-01 월 — 화~일만 영업
    expect(noHoursThatDay("영업: 화~일 11:00-21:00", "2027-03-01")).toBe(true);
    expect(noHoursThatDay("영업: 화~일 11:00-21:00", "2027-03-02")).toBe(false);
    expect(noHoursThatDay("영업: 11:00-21:00", "2027-03-01")).toBe(false);
    expect(noHoursThatDay(null, "2027-03-01")).toBe(false);
  });
  it("reads a Google Maps weekday table", () => {
    const n = "월요일 휴무일\n화요일 오전 11:00~오후 9:00\n수요일 오전 11:00~오후 3:00\n토요일 오전 10:00~오후 10:00";
    expect(openHours(n, "2027-03-03")).toEqual([{ open: 660, close: 900 }]);
    expect(openHours(n, "2027-03-06")).toEqual([{ open: 600, close: 1320 }]);
    expect(closedOn(n, "2027-03-01")).toBe(true);
    expect(openHours("営業時間 11:00〜21:00", "2027-03-03")).toEqual([{ open: 660, close: 1260 }]);
    // 표에서 복사 — 요일과 시간이 다른 줄
    const rows = "월요일\n휴무일\n화요일\n오전 11:00~오후 9:00\n수요일\t오전 11:00~오후 3:00";
    expect(closedOn(rows, "2027-03-01")).toBe(true);
    expect(closedOn(rows, "2027-03-02")).toBe(false);
    expect(openHours(rows, "2027-03-02")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours(rows, "2027-03-03")).toEqual([{ open: 660, close: 900 }]);
    const jp = "月曜日 定休日\n水曜日 11時30分～21時00分\n土曜日 10時00分～22時00分";
    expect(openHours(jp, "2027-03-03")).toEqual([{ open: 690, close: 1260 }]);
    expect(closedOn(jp, "2027-03-01")).toBe(true);
    expect(openHours("영업: 11시 30분 ~ 21시", "2027-03-03")).toEqual([{ open: 690, close: 1260 }]);
  });
});

describe("reservationOpens", () => {
  it("reads the sale start date and picks the year before the visit", () => {
    expect(reservationOpens("예약 필요\n예약 오픈: 2/10 10시", "2027-03-15")).toBe("2027-02-10");
    expect(reservationOpens("予約開始 2月10日", "2027-03-15")).toBe("2027-02-10");
    expect(reservationOpens("티켓 판매 시작 12월 10일", "2027-01-05")).toBe("2026-12-10");
    expect(reservationOpens("예약 필요", "2027-03-15")).toBe(null);
    expect(reservationOpens("예약 오픈: 전달 10일", "2027-03-15")).toBe("2027-02-10");
    expect(reservationOpens("예약 오픈: 전달 10일", "2027-04-02")).toBe("2027-03-10");
    expect(reservationOpens("예약 오픈: 전달 31일", "2027-03-02")).toBe("2027-02-28");
    expect(reservationOpens("예약 오픈: 전달 10일", "2027-01-05")).toBe("2026-12-10");
  });
});

describe("irregularClosed", () => {
  it("detects 不定休 / 부정기 휴무", () => {
    expect(irregularClosed("不定休")).toBe(true);
    expect(irregularClosed("부정기 휴무 — 인스타 확인")).toBe(true);
    expect(irregularClosed("휴무: 월")).toBe(false);
    expect(closedOn("不定休", "2027-03-01")).toBe(false);
    expect(toggleIrregularClosed("영업: 11-21")).toBe("영업: 11-21\n부정기 휴무");
    expect(toggleIrregularClosed("영업: 11-21\n不定休")).toBe("영업: 11-21");
    expect(closedDays("부정기 휴무")).toEqual([]);
    // 요일 칩이 '부정기 휴무' 줄을 지우지 않음
    expect(toggleClosedDay("부정기 휴무", 1)).toBe("부정기 휴무\n휴무: 월");
    expect(toggleClosedDay("부정기 휴무\n휴무: 월", 1)).toBe("부정기 휴무");
    expect(toggleHolidayShift("부정기 휴무\n휴무: 월")).toBe("부정기 휴무\n휴무: 월 (공휴일이면 다음 날)");
    // 2027-03-22 월 = 대체휴일 → 열고 23일(화)에 쉼
    expect(closedOn("부정기 휴무\n휴무: 월 (공휴일이면 다음 날)", "2027-03-22")).toBe(false);
    expect(closedOn("부정기 휴무\n휴무: 월 (공휴일이면 다음 날)", "2027-03-23")).toBe(true);
  });
});

describe("cashOnly", () => {
  it("detects cash-only notes", () => {
    expect(cashOnly("현금만 — 식권기")).toBe(true);
    expect(cashOnly("現金のみ")).toBe(true);
    expect(cashOnly("카드 불가")).toBe(true);
    expect(cashOnly("現金払いのみ")).toBe(true);
    expect(cashOnly("カード不可")).toBe(true);
    expect(cashOnly("현금 결제만 가능")).toBe(true);
    expect(cashOnly("Cash-only")).toBe(true);
    expect(cashOnly("카드 OK")).toBe(false);
    expect(cashOnly(null)).toBe(false);
  });
  it("toggles a 현금만 line", () => {
    expect(toggleCashOnly("영업: 11:00-21:00")).toBe("영업: 11:00-21:00\n현금만");
    expect(toggleCashOnly("영업: 11:00-21:00\n현금만")).toBe("영업: 11:00-21:00");
    expect(toggleCashOnly("")).toBe("현금만");
  });
});

import { needsReservation, toggleReservation } from "@/lib/weekday-notes";

describe("needsReservation", () => {
  it("is true until a done line is added", () => {
    expect(needsReservation("예약 필수 — 2주 전 오픈")).toBe(true);
    expect(needsReservation("要予約")).toBe(true);
    expect(needsReservation("예약 필요\n예약 완료")).toBe(false);
    expect(needsReservation("예약 정보: 19시 2명")).toBe(false);
    expect(needsReservation(null)).toBe(false);
    expect(toggleReservation("")).toBe("예약 필요");
    expect(toggleReservation("돈카츠\n")).toBe("돈카츠\n예약 필요");
    expect(toggleReservation("돈카츠\n예약 필요\n예약 완료")).toBe("돈카츠");
  });
});

import { closesBeforeEnd, minutesToClose, noHoursThatDay, openHours, outsideHours } from "@/lib/weekday-notes";

describe("openHours / outsideHours", () => {
  it("parses common formats", () => {
    expect(openHours("영업: 11:00-21:00")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours("営業時間 11:30〜20:00\n定休日：水")).toEqual([{ open: 690, close: 1200 }]);
    expect(openHours("영업 18시~2시")).toEqual([{ open: 1080, close: 1560 }]);
    expect(openHours("営業時間 11時～21時")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours("営業時間 11:00～22:00 (L.O.21:30)")).toEqual([{ open: 660, close: 1290 }]);
    expect(openHours("영업 18시~2시\n라스트 오더 1시")).toEqual([{ open: 1080, close: 1500 }]);
    expect(outsideHours("開館 9:30-17:00\n最終入館 16:30", "16:45")).toBe("영업 09:30–16:30");
    expect(openHours("開館時間 9:30〜17:00（入館は16:30まで）")).toEqual([{ open: 570, close: 990 }]);
    expect(openHours("拝観時間 9:00～17:00")).toEqual([{ open: 540, close: 1020 }]);
    expect(openHours("관람 9시~17시")).toEqual([{ open: 540, close: 1020 }]);
    expect(openHours("관람료 500-1000엔")).toEqual([]);
    expect(openHours("영업: 11-21")).toEqual([{ open: 660, close: 1260 }]);
    expect(openHours("휴무: 화")).toEqual([]);
    expect(openHours(null)).toEqual([]);
  });
  it("flags start times outside the hours", () => {
    expect(outsideHours("영업: 11:00-21:00", "21:30")).toBe("영업 11:00–21:00");
    expect(outsideHours("영업: 11:00-21:00", "10:00")).toBe("영업 11:00–21:00");
    expect(outsideHours("영업: 11:00-21:00", "12:00")).toBe(null);
    expect(outsideHours("영업 18시~2시", "01:00")).toBe(null);
    expect(outsideHours("영업 18시~2시", "15:00")).toBe("영업 18:00–02:00");
    expect(outsideHours("메모", "15:00")).toBe(null);
    expect(minutesToClose("영업: 11:00-21:00", "20:30")).toBe(30);
    expect(minutesToClose("영업 18시~2시", "01:00")).toBe(60);
    expect(minutesToClose("영업: 11:00-21:00", "22:00")).toBe(null);
    // 점심·저녁 사이 쉬는 가게
    const split = "영업 11:00~15:00, 17:00~22:00";
    expect(outsideHours(split, "19:00")).toBe(null);
    expect(outsideHours(split, "16:00")).toBe("영업 11:00–15:00 · 17:00–22:00");
    expect(minutesToClose(split, "14:30")).toBe(30);
    // 머무는 시간보다 일찍 닫음
    expect(closesBeforeEnd("영업: 11:00-21:00", "20:00", 90)).toBe(60);
    expect(closesBeforeEnd("영업: 11:00-21:00", "19:00", 90)).toBe(null);
    expect(closesBeforeEnd("영업: 11:00-21:00", "20:00", null)).toBe(null);
    expect(closesBeforeEnd("메모", "20:00", 90)).toBe(null);
  });
});

import { toggleHolidayShift } from "@/lib/weekday-notes";

describe("toggleHolidayShift", () => {
  it("adds and removes the holiday rule on the closed-day line", () => {
    expect(toggleHolidayShift("메모\n휴무: 월")).toBe("메모\n휴무: 월 (공휴일이면 다음 날)");
    expect(toggleHolidayShift("휴무: 월 (공휴일이면 다음 날)")).toBe("휴무: 월");
    expect(toggleHolidayShift("月曜休館（祝日の場合は翌日）")).toBe("月曜休館");
    expect(toggleHolidayShift("메모만")).toBe("메모만");
  });
});

import { toggleClosedDay } from "@/lib/weekday-notes";

describe("toggleClosedDay", () => {
  it("adds, extends and removes the closed-day line", () => {
    expect(toggleClosedDay("", 2)).toBe("휴무: 화");
    expect(toggleClosedDay("돈코츠 추천\n", 1)).toBe("돈코츠 추천\n휴무: 월");
    expect(toggleClosedDay("메모\n휴무: 화\n예약 필수", 1)).toBe("메모\n휴무: 월·화\n예약 필수");
    expect(toggleClosedDay("메모\n휴무: 화", 2)).toBe("메모");
    expect(toggleClosedDay("定休日：水曜日", 4)).toBe("휴무: 수·목");
    expect(toggleClosedDay("月曜休館（祝日の場合は翌日）", 2)).toBe("휴무: 월·화 (공휴일이면 다음 날)");
  });
});

import { isTaxFreeCandidate } from "@/lib/money";

describe("isTaxFreeCandidate", () => {
  it("is JPY shopping at or above 5,000", () => {
    expect(isTaxFreeCandidate({ amount: 5000, currency: "JPY", category: "shopping" })).toBe(true);
    expect(isTaxFreeCandidate({ amount: 4999, currency: "JPY", category: "shopping" })).toBe(false);
    expect(isTaxFreeCandidate({ amount: 9000, currency: "JPY", category: "food" })).toBe(false);
    expect(isTaxFreeCandidate({ amount: 90000, currency: "KRW", category: "shopping" })).toBe(false);
  });
});

import { cashSpent } from "@/lib/money";

describe("cashSpent", () => {
  it("sums only cash expenses in the currency", () => {
    const ex = [
      { amount: 1200, currency: "JPY", cash: true },
      { amount: 800, currency: "JPY" },
      { amount: 5000, currency: "KRW", cash: true },
      { amount: 300, currency: "JPY", cash: true },
    ];
    expect(cashSpent(ex, "JPY")).toBe(1500);
  });
});

import { weekRecap } from "@/lib/week-recap";

describe("weekRecap", () => {
  const day = (i: number, items: { placeId: number; visitedAt: string | null; rating: number | null }[] = []) => ({
    date: `2027-01-${String(i + 1).padStart(2, "0")}T00:00:00.000Z`,
    items,
  });
  const days = Array.from({ length: 14 }, (_, i) =>
    i === 2
      ? day(i, [
          { placeId: 1, visitedAt: "x", rating: 4 },
          { placeId: 2, visitedAt: "x", rating: 5 },
          { placeId: 3, visitedAt: null, rating: null },
        ])
      : day(i),
  );
  const expenses = [
    { amount: 1000, currency: "JPY", spentOn: "2027-01-03T00:00:00.000Z" },
    { amount: 500, currency: "JPY", spentOn: "2027-01-09T00:00:00.000Z" }, // week 2
  ];
  const trip = { days, expenses } as unknown as Parameters<typeof weekRecap>[0];
  it("summarizes the 7-day block ending today", () => {
    expect(weekRecap(trip, 6)).toEqual({ week: 1, visited: 2, totals: [["JPY", 1000]], best: { placeId: 2, rating: 5 } });
  });
  it("only on the last day of a week, only for 2+ week trips", () => {
    expect(weekRecap(trip, 5)).toBeNull();
    expect(weekRecap({ ...trip, days: trip.days.slice(0, 7) }, 6)).toBeNull();
  });
  it("also on the trip's last day when the final week is shorter than 7 days", () => {
    const long = { ...trip, days: [...trip.days, day(14), day(15)] } as typeof trip; // 16일 — WEEK 3 = 15·16일차
    expect(weekRecap(long, 15)).toEqual({ week: 3, visited: 0, totals: [], best: null });
    expect(weekRecap(long, 14)).toBeNull();
  });
});

import { parseRoutines } from "@/lib/weekday-notes";

describe("parseRoutines", () => {
  it("reads '매주 — 할 일: 요일' lines only", () => {
    const notes = "쓰레기 — 타는 쓰레기: 월\n매주 — 빨래: 수·일\n매주 — 장보기: \n와이파이: x";
    expect(parseRoutines(notes)).toEqual([{ kind: "빨래", days: [0, 3] }]);
    expect(garbageOn(parseRoutines(notes), "2027-01-06")).toEqual(["빨래"]); // 수
  });
});

import { CHECKOUT_KEY, DOOR_KEY, WIFI_KEY, noteValue } from "@/lib/weekday-notes";

describe("note values", () => {
  it("skips an empty template line instead of grabbing the next line", () => {
    const notes = "현관·도어락: \n와이파이: gotrip-5G / 1234\n체크아웃 방법: 열쇠는 우편함";
    expect(noteValue(notes, DOOR_KEY)).toBe(undefined);
    expect(noteValue(notes, WIFI_KEY)).toBe("gotrip-5G / 1234");
    expect(noteValue(notes, CHECKOUT_KEY)).toBe("열쇠는 우편함");
  });
  it("reads values and ignores unrelated keys", () => {
    expect(noteValue("Wi-Fi 비번: abc", WIFI_KEY)).toBe("abc");
    expect(noteValue("현관 비밀번호: 4821#", DOOR_KEY)).toBe("4821#");
    expect(noteValue("숙소 현관: 1234", DOOR_KEY)).toBe("1234");
    expect(noteValue("체크아웃 시간: 10시", CHECKOUT_KEY)).toBe(undefined);
  });
});

import { nearestDay } from "@/lib/geo";

describe("nearest day for an unscheduled place", () => {
  const byId = new Map([
    [1, { lat: 35.6595, lng: 139.7005 }], // 시부야
    [2, { lat: 35.7148, lng: 139.7967 }], // 아사쿠사
  ]);
  const days = [{ items: [{ placeId: 1 }] }, { items: [{ placeId: 2 }] }, { items: [] }];
  it("picks the day with the closest planned place", () => {
    expect(nearestDay({ lat: 35.7101, lng: 139.8107 }, days, byId)?.idx).toBe(1); // 스카이트리 → 아사쿠사 날
  });
  it("ignores past days and far places", () => {
    expect(nearestDay({ lat: 35.66, lng: 139.70 }, days, byId, 1)).toBe(null); // 시부야 날은 지났고 아사쿠사는 멀다
    expect(nearestDay({ lat: null, lng: null }, days, byId)).toBe(null);
  });
});

describe("seasonTipsFor", () => {
  it("returns tips for the months a Japan trip spans, once each", () => {
    const t = seasonTipsFor("Asia/Tokyo", [11, 12, 12, 1]);
    expect(t.map((x) => x.month).join(",")).toBe("11,12,1");
    expect(seasonTipsFor("Europe/Paris", [12]).length).toBe(0);
  });
});

describe("weekdaysIn ranges", () => {
  it("expands 월~금 / 月〜金 / 평일 / 주말 / 금~월 (wraps)", () => {
    expect(weekdaysIn("월~금").join(",")).toBe("1,2,3,4,5");
    expect(weekdaysIn("月〜水").join(",")).toBe("1,2,3");
    expect(weekdaysIn("평일").join(",")).toBe("1,2,3,4,5");
    expect(weekdaysIn("주말").join(",")).toBe("0,6");
    expect(weekdaysIn("금~월").join(",")).toBe("0,1,5,6");
    expect(weekdaysIn("월·목").join(",")).toBe("1,4");
    expect(weekdaysIn("매일").join(",")).toBe("");
    expect(weekdaysIn("월요일~수요일").join(",")).toBe("1,2,3");
  });
});

import { GUIDE_COUNTRY } from "@/lib/local-guide-meta";

describe("GUIDE_COUNTRY", () => {
  it("matches the guides in lib/local-guide", () => {
    for (const tz of ["Asia/Tokyo", "Asia/Taipei", "Asia/Bangkok", "Asia/Ho_Chi_Minh", "Asia/Seoul", "Europe/Paris"]) {
      expect(GUIDE_COUNTRY[tz] ?? "").toBe(localGuideFor(tz)?.country ?? "");
    }
  });
});

import { splitPastedList } from "@/app/(app)/trips/[id]/checklist-tab";
describe("splitPastedList", () => {
  it("strips bullets, numbers and checkboxes, drops blanks and duplicates", () => {
    expect(splitPastedList("여권\n- 충전기\n• 어댑터(110V)\n☐ 상비약\n1. 동전지갑\n2) 엔화\n- [ ] 선크림\n[x] 우산\n\n여권")).toEqual([
      "여권", "충전기", "어댑터(110V)", "상비약", "동전지갑", "엔화", "선크림", "우산",
    ]);
  });
});

describe("seasonTipsFor other countries", () => {
  it("has tips for Taiwan, Thailand and Vietnam", () => {
    expect(seasonTipsFor("Asia/Taipei", [8])[0]?.month).toBe(8);
    expect(seasonTipsFor("Asia/Bangkok", [4])[0]?.text.includes("송끄란")).toBe(true);
    expect(seasonTipsFor("Asia/Ho_Chi_Minh", [2])[0]?.text.includes("뗏")).toBe(true);
  });
});

describe("holidayOn other countries", () => {
  it("knows fixed national days and lunar new year seasons", () => {
    expect(holidayOn("Asia/Taipei", "2026-10-10")?.kind).toBe("holiday");
    expect(holidayOn("Asia/Taipei", "2026-02-17")?.name.includes("춘절")).toBe(true);
    expect(holidayOn("Asia/Taipei", "2026-02-20")?.kind).toBe("season");
    expect(holidayOn("Asia/Taipei", "2026-03-10")).toBe(null);
    expect(holidayOn("Asia/Bangkok", "2027-04-13")?.name.includes("송끄란")).toBe(true);
    expect(holidayOn("Asia/Ho_Chi_Minh", "2027-02-06")?.name.includes("뗏")).toBe(true);
    expect(holidayOn("Asia/Ho_Chi_Minh", "2026-09-02")?.kind).toBe("holiday");
  });
});

describe("suggestedChecklist seasons", () => {
  it("adds winter items for a December–January Japan stay, none without months", () => {
    const winter = suggestedChecklist("Asia/Tokyo", 30, [12, 1]);
    expect(winter.includes("핫팩(카이로)")).toBe(true);
    expect(winter.filter((x) => x === "히트텍·내복").length).toBe(1);
    expect(suggestedChecklist("Asia/Tokyo", 3).includes("핫팩(카이로)")).toBe(false);
    expect(suggestedBuyList("Asia/Tokyo", [3])[0]).toContain("벚꽃");
    expect(suggestedBuyList("Asia/Tokyo", [6]).some((x) => x.includes("벚꽃"))).toBe(false);
  });
});

import { dailyPhrase } from "@/lib/daily-phrase";
describe("dailyPhrase", () => {
  it("rotates by trip day, none outside the trip or for unsupported countries", () => {
    expect(dailyPhrase("Asia/Tokyo", 0)?.local).toBe("すみません");
    expect(dailyPhrase("Asia/Tokyo", 30)?.local).toBe("すみません");
    expect(dailyPhrase("Asia/Tokyo", -1)).toBe(null);
    expect(dailyPhrase("Europe/Paris", 3)).toBe(null);
  });
  it("연말·새해·떠나는 날엔 그날 인사 (일본만)", () => {
    const on = (d: string, last = false) => dailyPhrase("Asia/Tokyo", 0, d, last)?.local;
    expect([on("2026-12-27"), on("2026-12-28"), on("2026-12-31"), on("2027-01-01"), on("2027-01-04")]).toEqual([
      "すみません", "よいお年を", "よいお年を", "あけましておめでとうございます", "すみません",
    ]);
    expect(on("2027-01-03", true)).toBe("お世話になりました");
    expect(dailyPhrase("Asia/Taipei", 1, "2027-01-01")?.local).toBe("謝謝");
  });
  it("인사는 지금 시각에 맞게", () => {
    const at = (day: number, hour?: number) => dailyPhrase("Asia/Tokyo", day, "2027-01-06", false, hour)?.local;
    expect([at(27, 10), at(27, 14), at(27, 20), at(26, 20), at(27)]).toEqual(["おはようございます", "こんにちは", "こんばんは", "こんばんは", "こんばんは"]);
    expect(at(0, 20)).toBe("すみません");
  });
});

describe("dailyPhrase other countries", () => {
  it("has lists for Taiwan, Thailand and Vietnam", () => {
    expect(dailyPhrase("Asia/Taipei", 1)?.local).toBe("謝謝");
    expect(dailyPhrase("Asia/Bangkok", 0)?.reading.includes("싸왓디")).toBe(true);
    expect(dailyPhrase("Asia/Ho_Chi_Minh", 12)?.local).toBe("Xin chào");
  });
});

import { dutyItem, wrapUpItems } from "@/lib/wrap-up";
describe("dutyItem", () => {
  it("쇼핑이 면세 한도의 6할을 넘을 때만", () => {
    expect(dutyItem(600_000, 1400)).toBe(null);
    expect(dutyItem(1_260_000, 1400)?.text).toBe("쇼핑으로 적은 돈 약 900달러 — 한국 면세는 한 사람 800달러");
    expect(dutyItem(null, 1400)).toBe(null);
    expect(dutyItem(1_260_000, undefined)).toBe(null);
  });
});

describe("wrapUpItems", () => {
  it("puts country items first, common items for everyone, unique ids", () => {
    const jp = wrapUpItems("Asia/Tokyo");
    expect(jp[0].id).toBe("luggage");
    expect(new Set(jp.map((i) => i.id)).size).toBe(jp.length);
    expect(wrapUpItems("Europe/Paris").some((i) => i.id === "checkin")).toBe(true);
  });
  it("이틀 안 남으면 공항 택배는 빼고, 떠나는 날엔 체크인부터", () => {
    expect(wrapUpItems("Asia/Tokyo", 2).some((i) => i.id === "luggage")).toBe(true);
    expect(wrapUpItems("Asia/Tokyo", 1).some((i) => i.id === "luggage")).toBe(false);
    expect(wrapUpItems("Asia/Tokyo", 0).map((i) => i.id)).toEqual(["checkin", "chargers", "return", "garbage", "korea", "ic", "fridge"]);
  });
});

import { arrivalItems } from "@/lib/wrap-up";
describe("arrivalItems", () => {
  it("데이터가 맨 위, 메모에 이미 적은 건 뺌", () => {
    expect(arrivalItems("Asia/Tokyo")[0].id).toBe("sim");
    expect(arrivalItems("Asia/Tokyo", { garbage: true, wifi: true }).map((i) => i.id)).toEqual(["sim", "ic", "safety", "neighborhood"]);
  });
  it("country items come right after data, unique ids", () => {
    const jp = arrivalItems("Asia/Tokyo");
    expect(jp[1].id).toBe("ic");
    expect(new Set(jp.map((i) => i.id)).size).toBe(jp.length);
  });
});

import { longStayTemplate } from "@/app/(app)/trips/[id]/trip-notes";
describe("longStayTemplate", () => {
  it("keeps Japan garbage-by-day lines and swaps them per country in the same place", () => {
    const jp = longStayTemplate("Asia/Tokyo").split("\n");
    expect(jp.includes("쓰레기 — 타는 쓰레기: ")).toBe(true);
    const tw = longStayTemplate("Asia/Taipei").split("\n");
    expect(tw.includes("쓰레기차 — 시간·장소: ")).toBe(true);
    expect(tw.some((l) => l.includes("타는 쓰레기"))).toBe(false);
    expect(tw.indexOf("쓰레기차 — 시간·장소: ")).toBe(jp.indexOf("쓰레기 — 타는 쓰레기: "));
    expect(longStayTemplate("Asia/Bangkok").includes("그랩 집 주소(영문)")).toBe(true);
  });
});

import { backupSchema } from "@/lib/schemas/backup";
describe("backupSchema", () => {
  const trip = {
    id: 1, title: "도쿄", startDate: "2026-05-10T00:00:00.000Z", endDate: "2026-05-11T00:00:00.000Z", timezone: "Asia/Tokyo",
    coverColor: null, shareToken: null, budgetAmount: null, budgetCurrency: null, walletCashIn: null, notes: null,
    days: [{ id: 9, date: "2026-05-10T00:00:00.000Z", order: 0, notes: null, items: [{ id: 3, placeId: 7, order: 0, startTime: "10:00", durationMin: 60, memo: null, visitedAt: null, rating: null }] }],
    places: [{ id: 7, name: "센소지", alias: null, address: null, lat: 35.7, lng: 139.8, category: "sight", link: null, notes: null, googlePlaceId: null }],
    checklists: [{ id: 1, text: "여권", category: null, done: false, order: 0 }],
    bookings: [{ id: 1, kind: "stay", title: "호텔", startAt: "2026-05-10T15:00:00.000Z", endAt: null, localTime: true, location: null, code: null, notes: null }],
    expenses: [{ id: 1, amount: 1200, currency: "JPY", category: "food", memo: "라멘", cash: true, spentOn: "2026-05-10T00:00:00.000Z" }],
  };
  it("accepts an export file and rejects other JSON", () => {
    expect(backupSchema.safeParse({ app: "gotrip", version: 1, exportedAt: "x", trips: [trip] }).success).toBe(true);
    expect(backupSchema.safeParse({ hello: 1 }).success).toBe(false);
    expect(backupSchema.safeParse({ app: "gotrip", version: 1, trips: [{ ...trip, bookings: [{ ...trip.bookings[0], kind: "rocket" }] }] }).success).toBe(false);
  });
});

import { stayGaps, hasStayTonight } from "@/lib/stay-gaps";
describe("stayGaps", () => {
  const stay = (a: string, b: string) => ({ kind: "stay", startAt: `${a}T15:00:00.000Z`, endAt: `${b}T10:00:00.000Z`, localTime: true });
  it("finds nights without a stay booking, merged into ranges", () => {
    expect(stayGaps("2026-12-05", "2027-01-10", [stay("2026-12-05", "2027-01-03")])).toEqual([{ from: "2027-01-03", to: "2027-01-09", nights: 7 }]);
    expect(stayGaps("2026-12-05", "2026-12-10", [stay("2026-12-05", "2026-12-07"), stay("2026-12-08", "2026-12-10")])).toEqual([{ from: "2026-12-07", to: "2026-12-07", nights: 1 }]);
    expect(stayGaps("2026-12-05", "2026-12-10", [])).toEqual([]);
  });
  it("answers for tonight", () => {
    const b = [stay("2026-12-05", "2026-12-07")];
    expect(hasStayTonight("2026-12-05", "2026-12-10", b, "2026-12-06")).toBe(true);
    expect(hasStayTonight("2026-12-05", "2026-12-10", b, "2026-12-08")).toBe(false);
    expect(hasStayTonight("2026-12-05", "2026-12-10", b, "2026-12-10")).toBe(null);
    expect(hasStayTonight("2026-12-05", "2026-12-10", [], "2026-12-08")).toBe(null);
  });
});

import { dayRouteLink, dayShareText } from "@/lib/day-share";
describe("dayShareText", () => {
  it("lists times, names, memos and map links", () => {
    const placeById = new Map([
      [1, { id: 1, name: "센소지", alias: null, address: null, lat: 35.7, lng: 139.79, googlePlaceId: null }],
      [2, { id: 2, name: "동네 우동집", alias: null, address: "도쿄 어딘가", lat: null, lng: null, googlePlaceId: null, notes: "현금만" }],
    ]);
    const t = dayShareText({ tripTitle: "도쿄", dayNumber: 2, dateLabel: "5.11 월", placeById, items: [
      { placeId: 1, startTime: "10:00", durationMin: 90, memo: "아침 일찍" },
      { placeId: 2, startTime: null, durationMin: null, memo: null },
    ] });
    expect(t.split("\n")[0]).toBe("도쿄 · Day 2 5.11 월");
    expect(t.includes("1. 10:00–11:30 센소지")).toBe(true);
    expect(t.includes("query=35.7%2C139.79")).toBe(true);
    expect(t.includes("2. 동네 우동집 (현금만)\n   도쿄 어딘가")).toBe(true);
    expect(dayShareText({ tripTitle: "도쿄", dayNumber: 2, dateLabel: "5.11 월", placeById, items: [], weather: "☀️ 15°/6°" }).split("\n")[0]).toBe(
      "도쿄 · Day 2 5.11 월 ☀️ 15°/6°",
    );
  });
  it("하루 동선 — 순서대로 잇고, 다 가까울 때만 걷기로", () => {
    const p = (lat: number, lng: number) => ({ lat, lng });
    const q = (l: string | null) => new URL(l!).searchParams;
    const near = q(dayRouteLink([p(35.7, 139.7), { lat: null, lng: null }, p(35.705, 139.705), p(35.71, 139.71)]));
    expect([near.get("origin"), near.get("waypoints"), near.get("destination"), near.get("travelmode")]).toEqual(["35.7,139.7", "35.705,139.705", "35.71,139.71", "walking"]);
    expect(q(dayRouteLink([p(35.7, 139.7), p(35.3, 139.5)])).get("travelmode")).toBe(null);
    expect(dayRouteLink([p(35.7, 139.7)])).toBe(null);
  });
});

import { isDomesticRoute } from "@/lib/airports";
describe("isDomesticRoute", () => {
  it("is domestic only for two known airports of the same country", () => {
    expect(isDomesticRoute("KIX → CTS")).toBe(true);
    expect(isDomesticRoute("GMP → CJU")).toBe(true);
    expect(isDomesticRoute("ICN → KIX")).toBe(false);
    expect(isDomesticRoute("ABC → XYZ")).toBe(false);
    expect(isDomesticRoute("대한항공")).toBe(false);
  });
});

describe("expenseSummaryText long trips", () => {
  it("groups by week when there are more than 10 days of records", () => {
    const ex = Array.from({ length: 15 }, (_, i) => ({ amount: 1000, currency: "JPY", spentOn: `2026-12-${String(5 + i).padStart(2, "0")}T00:00:00.000Z` }));
    const t = expenseSummaryText("오사카", ex, 1, (d) => d.slice(5));
    expect(t.includes("1주차 12-05–12-11")).toBe(true);
    expect(t.includes("3주차")).toBe(true);
    expect(t.split("\n").length).toBe(6);
    const short = expenseSummaryText("도쿄", ex.slice(0, 3), 1, (d) => d.slice(5));
    expect(short.includes("12-06")).toBe(true);
  });
});

describe("backupSchema hardening", () => {
  const base = { app: "gotrip", version: 1, trips: [{ title: "x", startDate: "2026-05-10", endDate: "2026-05-11", timezone: "Asia/Tokyo", days: [], places: [], checklists: [], bookings: [], expenses: [] }] };
  it("rejects bad timezones, colors and currencies", () => {
    expect(backupSchema.safeParse(base).success).toBe(true);
    expect(backupSchema.safeParse({ ...base, trips: [{ ...base.trips[0], timezone: "Mars/Base" }] }).success).toBe(false);
    expect(backupSchema.safeParse({ ...base, trips: [{ ...base.trips[0], coverColor: "red;background:url(x)" }] }).success).toBe(false);
    expect(backupSchema.safeParse({ ...base, trips: [{ ...base.trips[0], expenses: [{ amount: 1, currency: "1$!", spentOn: "2026-05-10" }] }] }).success).toBe(false);
  });
});

import { computeItemTimeState } from "@/app/(app)/trips/[id]/plan-view-helpers";
import { sunnySwapTargets } from "@/app/(app)/trips/[id]/plan-view-helpers";

describe("sunnySwapTargets", () => {
  it("pairs a rainy day with outdoor plans to the first sunny day without outdoor plans", () => {
    const places = new Map([
      [1, { name: "우에노 공원" }],
      [2, { name: "라멘집" }],
    ]);
    const w = (label: string) => ({ label, max: 10, min: 5, code: 0 }) as never;
    const days = [
      { id: 10, date: "2027-03-01", items: [{ placeId: 1, visitedAt: null }] },
      { id: 11, date: "2027-03-02", items: [{ placeId: 1, visitedAt: null }] }, // 맑지만 야외 있음
      { id: 12, date: "2027-03-03", items: [{ placeId: 2, visitedAt: null }] },
    ];
    const weather = { "2027-03-01": w("비"), "2027-03-02": w("맑음"), "2027-03-03": w("구름 조금") };
    expect([...sunnySwapTargets(days, weather, places, 0)]).toEqual([[10, { id: 12, n: 3 }]]);
    // 다녀온 곳 있는 날은 제외
    const visited = [{ ...days[0], items: [{ placeId: 1, visitedAt: "2027-03-01T10:00:00Z" }] }, ...days.slice(1)];
    expect(sunnySwapTargets(visited, weather, places, 0).size).toBe(0);
  });
});
describe("computeItemTimeState with trip timezone", () => {
  it("judges now/past by the trip's wall clock, whatever the device timezone", () => {
    // 2026-12-10 13:30 Asia/Tokyo == 04:30Z
    const now = new Date("2026-12-10T04:30:00Z");
    expect(computeItemTimeState("13:00", 90, "2026-12-10T00:00:00.000Z", now, "Asia/Tokyo")).toBe("now");
    expect(computeItemTimeState("10:00", 90, "2026-12-10T00:00:00.000Z", now, "Asia/Tokyo")).toBe("past");
    expect(computeItemTimeState("16:00", 90, "2026-12-10T00:00:00.000Z", now, "Asia/Tokyo")).toBe("upcoming");
  });
});

describe("holidays 2028", () => {
  it("covers Japanese 2028 holidays and the 2028 lunar new year", () => {
    expect(holidayOn("Asia/Tokyo", "2028-07-17")?.name.includes("바다의 날")).toBe(true);
    expect(holidayOn("Asia/Ho_Chi_Minh", "2028-01-26")?.name.includes("뗏")).toBe(true);
  });
});

import { airportBy } from "@/lib/airports";
describe("airportBy", () => {
  it("flags when the recommended time is the night before", () => {
    expect(airportBy("09:10", false)).toEqual({ time: "07:10", prevDay: false });
    expect(airportBy("01:10", false)).toEqual({ time: "23:10", prevDay: true });
    expect(airportBy("00:30", true)).toEqual({ time: "23:30", prevDay: true });
  });
  it("keeps item states across midnight-capped items by wall clock", () => {
    const now = new Date("2026-12-10T14:50:00Z"); // 23:50 Tokyo
    expect(computeItemTimeState("23:00", 120, "2026-12-10T00:00:00.000Z", now, "Asia/Tokyo")).toBe("now");
    const later = new Date("2026-12-10T15:10:00Z"); // 00:10 next day Tokyo
    expect(computeItemTimeState("23:00", 120, "2026-12-10T00:00:00.000Z", later, "Asia/Tokyo")).toBe("past");
  });
});

describe("dayShareText with bookings", () => {
  it("puts the day's bookings on top", () => {
    const t = dayShareText({ tripTitle: "도쿄", dayNumber: 1, dateLabel: "5.10 일", placeById: new Map(), items: [], events: [{ time: "09:10", label: "출발", title: "ICN → NRT" }] });
    expect(t).toBe("도쿄 · Day 1 5.10 일\n\n[출발] 09:10 ICN → NRT");
  });
});

import { sakuraOn } from "@/lib/sakura";

describe("sakura season (평년)", () => {
  const tokyo = { lat: 35.66, lng: 139.7 };
  it("tracks the phase around Tokyo's average bloom (3/24) and full bloom (4/1)", () => {
    expect(sakuraOn("2027-03-01", tokyo)).toBe(null);
    expect(sakuraOn("2027-03-14", tokyo)?.phase).toBe("soon");
    expect(sakuraOn("2027-03-14", tokyo)?.days).toBe(10);
    expect(sakuraOn("2027-03-14", tokyo)?.spots[0][0]).toBe("우에노 공원");
    expect(sakuraOn("2027-03-25", tokyo)?.phase).toBe("blooming");
    expect(sakuraOn("2027-04-01", tokyo)?.phase).toBe("full");
    expect(sakuraOn("2027-04-08", tokyo)?.phase).toBe("falling");
    expect(sakuraOn("2027-04-15", tokyo)).toBe(null);
  });
  it("picks the nearest city and skips far regions", () => {
    expect(sakuraOn("2027-03-25", { lat: 34.67, lng: 135.5 })?.city).toBe("오사카");
    expect(sakuraOn("2027-03-25", { lat: 43.06, lng: 141.35 })).toBe(null); // 삿포로
    expect(sakuraOn("2027-03-25", null)?.city).toBe("도쿄");
  });
});


describe("prep timeline tap-to-complete", () => {
  it("every step is recognised as done by a checklist item with its own text", () => {
    for (const tz of ["Asia/Tokyo", "Asia/Taipei", "Asia/Bangkok", "Asia/Ho_Chi_Minh", "Asia/Seoul"]) {
      const steps = prepTimeline(tz, 30, 100, [], [], [3]);
      const done = steps.map(({ step }) => ({ text: step.text, done: true }));
      for (const s of prepTimeline(tz, 30, 100, done, [], [3])) {
        if (s.step.byBooking) continue;
        expect(`${tz} ${s.step.text} ${s.status}`).toBe(`${tz} ${s.step.text} done`);
      }
    }
  });
});

describe("seasonal prep steps", () => {
  it("adds sakura and pollen steps only for a Japan spring trip", () => {
    const has = (tz: string, months: number[], w: string) => prepTimeline(tz, 30, 100, [], [], months).some((s) => s.step.text.includes(w));
    expect(has("Asia/Tokyo", [3], "벚꽃")).toBe(true);
    expect(has("Asia/Tokyo", [3], "꽃가루")).toBe(true);
    expect(has("Asia/Tokyo", [7], "벚꽃")).toBe(false);
    expect(has("Asia/Taipei", [3], "벚꽃")).toBe(false);
  });
});

import { extractMapsUrls } from "@/lib/maps-url";

describe("extract several maps links", () => {
  it("splits links separated by spaces, newlines, or glued together", () => {
    expect(extractMapsUrls("https://maps.app.goo.gl/aaa\nhttps://maps.app.goo.gl/bbb")).toEqual([
      "https://maps.app.goo.gl/aaa",
      "https://maps.app.goo.gl/bbb",
    ]);
    expect(extractMapsUrls("이치란 https://maps.app.goo.gl/aaahttps://maps.app.goo.gl/bbb https://example.com/x").length).toBe(2);
    expect(extractMapsUrls("https://maps.app.goo.gl/aaa https://maps.app.goo.gl/aaa").length).toBe(1);
  });
});

import { nearestWithin, regionChangesOn, weatherRegions } from "@/lib/weather-regions";
import { nearCity } from "@/lib/sakura";

describe("weatherRegions", () => {
  it("splits Tokyo and Kyoto legs and fills empty days from the previous day", () => {
    const places = [
      { id: 1, lat: 35.68, lng: 139.77 }, // 도쿄
      { id: 2, lat: 35.66, lng: 139.7 }, // 시부야
      { id: 3, lat: 35.01, lng: 135.77 }, // 교토
      { id: 4, lat: 34.69, lng: 135.5 }, // 오사카 (교토에서 ~45km)
    ];
    const day = (date: string, ids: number[]) => ({ date: `${date}T00:00:00.000Z`, items: ids.map((placeId) => ({ placeId })) });
    const r = weatherRegions({
      places,
      days: [day("2027-03-01", []), day("2027-03-02", [1, 2]), day("2027-03-03", []), day("2027-03-04", [3]), day("2027-03-05", [4]), day("2027-03-06", [])],
    });
    expect(r.length).toBe(2);
    expect(r[0].dates).toEqual(["2027-03-01", "2027-03-02", "2027-03-03"]);
    expect(r[1].dates).toEqual(["2027-03-04", "2027-03-05", "2027-03-06"]);
    expect(r[1].lat).toBe(35);
    const trip = { places, days: [day("2027-03-01", []), day("2027-03-02", [1, 2]), day("2027-03-03", []), day("2027-03-04", [3]), day("2027-03-05", [4])] };
    expect(regionChangesOn(trip, "2027-03-04")).toBe(true); // 교토로
    expect(regionChangesOn(trip, "2027-03-05")).toBe(false); // 교토→오사카 같은 지역
    expect(regionChangesOn(trip, "2027-03-01")).toBe(false);
    expect(nearCity({ lat: 35.01, lng: 135.77 })).toBe("교토");
    expect(nearCity({ lat: 34.738, lng: 135.514 })).toBe("오사카"); // 교토에서 60km 안이지만 오사카가 더 가까움
    expect(nearCity({ lat: 34.8394, lng: 134.6939 })).toBe("히메지"); // 고베(48km)가 아니라
    expect(nearCity({ lat: 34.3955, lng: 132.4536 })).toBe("히로시마"); // 평화공원 — 미야지마가 아니라
    expect(nearCity({ lat: 34.66, lng: 133.92 })).toBe("오카야마");
    expect(nearCity({ lat: 26.21, lng: 127.68 })).toBe(null); // 오키나와 — 표에 없음
    expect(weatherRegions({ places: [], days: [day("2027-03-01", [])] })).toEqual([]);
    expect(weatherRegions({ places: [], days: [day("2027-03-01", [])], timezone: "Asia/Tokyo" })).toEqual([
      { lat: 35.7, lng: 139.7, dates: ["2027-03-01"] },
    ]);
    const stays = [{ id: 9, lat: 35.66, lng: 139.7 }, { id: 8, lat: 35.0, lng: 135.77 }, { id: 7, lat: null, lng: null }];
    expect(nearestWithin(r[1], stays, 80)?.id).toBe(8);
    expect(nearestWithin(r[0], stays, 80)?.id).toBe(9);
    expect(nearestWithin({ lat: 43.06, lng: 141.35 }, stays, 80)).toBe(undefined);
  });
});

import { sakuraTrip } from "@/lib/sakura";

describe("sakuraTrip", () => {
  it("finds the city when the trip overlaps sakura season", () => {
    const kyoto = () => ({ lat: 35.01, lng: 135.77 });
    expect(sakuraTrip(["2027-03-01", "2027-03-20"], kyoto)?.city).toBe("교토");
    expect(sakuraTrip(["2027-03-01", "2027-03-05"], kyoto)).toBe(null);
    expect(sakuraTrip(["2027-03-25"], () => null)?.spots.length).toBe(4);
  });
});

import { isMovingDay } from "@/lib/booking-time";
describe("isMovingDay", () => {
  it("needs a stay check-out and a stay check-in on the same day", () => {
    const ev = (kind: string, label: string) => ({ booking: { kind }, label });
    expect(isMovingDay([ev("stay", "체크아웃"), ev("stay", "체크인")])).toBe(true);
    expect(isMovingDay([ev("stay", "체크아웃"), ev("flight", "출발")])).toBe(false);
    expect(isMovingDay([ev("stay", "체크인")])).toBe(false);
  });
});

describe("footprint", () => {
  it("다녀온 곳만, Day 별 거리 합 — 체크가 없으면 계획 전부", () => {
  const places = [
    { id: 1, name: "A", lat: 35, lng: 139 },
    { id: 2, name: "B", alias: "비", lat: 35, lng: 139.1 },
    { id: 3, name: "C", lat: null, lng: null },
  ];
  const it = (placeId: number, visited: boolean, rating: number | null = null) => ({ placeId, visitedAt: visited ? "x" : null, rating });
  const days = [
    { date: "2027-03-01T00:00:00Z", items: [it(1, true), it(2, true, 5), it(3, false)] },
    { date: "2027-03-02T00:00:00Z", items: [it(3, false)] },
  ];
  const fp = footprint({ days, places });
  expect(fp.visitedOnly).toBe(true);
  expect(fp.days.length).toBe(1);
  expect(fp.days[0].stops.map((s) => s.label)).toEqual(["A", "비"]);
  expect(fp.km > 8 && fp.km < 10).toBe(true);
  expect(fp.places).toBe(2);
  // 체크를 안 쓴 여행 — 계획 전부
  const none = footprint({ days: days.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i, visitedAt: null })) })), places });
  expect(none.visitedOnly).toBe(false);
  expect(none.days.length).toBe(2);
  });
});

describe("tripStats", () => {
  it("시작한 여행만 합산 — 날 수·단골·가장 큰 지출·연도별", () => {
    const e = (amount: number, memo: string | null, category = "food", currency = "JPY") => ({ amount, currency, category, memo });
    const s = tripStats(
      [
        { id: 1, title: "오사카", startDate: "2026-05-25T00:00:00Z", endDate: "2026-05-30T00:00:00Z", places: 4, visited: 3, expenses: [e(500, "LAWSON", "living"), e(4000, "SUSHIRO"), e(300, "lawson ", "living")] },
        { id: 2, title: "구마모토", startDate: "2026-12-09T00:00:00Z", endDate: "2026-12-20T00:00:00Z", places: 2, visited: 0, expenses: [e(9000, "WAGYU"), e(200, "LAWSON", "living"), e(10000, null, "stay", "KRW")] },
        { id: 3, title: "아직 안 간 여행", startDate: "2027-03-01T00:00:00Z", endDate: "2027-03-30T00:00:00Z", places: 9, visited: 0, expenses: [e(99999, "미리 낸 숙소", "stay")] },
      ],
      "2026-12-11",
    );
    expect(s.trips).toBe(2);
    expect(s.days).toBe(6 + 3); // 여행 중인 건 오늘까지
    expect(s.places).toBe(6);
    expect(s.main).toBe("JPY");
    expect(s.regulars).toEqual([{ name: "LAWSON", count: 3, trips: 2 }]);
    // 환율을 모르면 주 통화끼리만
    const jpy = inOneCurrency(s, null);
    expect(jpy.biggest).toMatchObject({ name: "WAGYU", amount: 9000, trip: "구마모토" });
    expect(jpy.priciest?.title).toBe("구마모토");
    expect(jpy.byCat[0]).toEqual(["food", 13000]);
    // 알면 원화로 합쳐서 — 원화로 낸 숙소도 분류에 들어감
    const krw = inOneCurrency(s, { JPY: 1 });
    expect(krw.biggest).toMatchObject({ category: "stay", amount: 10000, currency: "KRW" });
    expect([krw.currency, krw.byCat]).toEqual(["KRW", [["food", 13000], ["stay", 10000], ["living", 1000]]]);
    expect(s.years).toEqual([{ year: 2026, trips: 2, days: 9 }]);
    expect(s.perTrip[0].title).toBe("구마모토");
  });
});

describe("QA 리포트 회귀", () => {
  it("항공편 메일의 좌석을 메모에 넣음", () => {
    const r = parseBookingText("대한항공 KE723\n인천(ICN) 12월 5일 09:10 → 오사카(KIX) 11:00\n예약번호 ABC123\n좌석 23A");
    expect(r.notes).toBe("예약번호 ABC123 · 좌석 23A");
  });
  it("시간대 이름 대신 나라 이름", () => {
    expect(timezoneCity("Asia/Tokyo")).toBe("일본");
    expect(timezoneCity("America/Chicago")).toBe("Chicago");
  });
  it("제목에 도시가 있으면 지도·검색이 그 도시에서 시작", () => {
    expect(Math.round(tzCenter("Asia/Tokyo", "오사카 3박")!.lat)).toBe(35); // 34.69
    expect(tzCenter("Asia/Tokyo", "오사카 3박")!.lng < 136).toBe(true);
    expect(tzCenter("Asia/Tokyo", "일본 여행")!.lng > 139).toBe(true);
    expect(searchBias([], "Asia/Tokyo", "오사카 3박")!.east < 137).toBe(true);
    expect(guessTimeZone("간사이 1달")).toBe("Asia/Tokyo");
    expect(tzCenter("Asia/Seoul", "간사이 1달")!.lng > 135).toBe(true);
  });
});

describe("parseBookingText — 예약 화면을 그대로 복사", () => {
  it("아고다: 예약 번호가 다음 줄, 주소는 라벨 없이 우편번호 줄", () => {
    const r = parseBookingText(
      "고객님의 예약은 확정되었습니다\n예약 번호\n1801248898\n2027년 3월 16일 화요일 - 2027년 3월 18일 목요일\n사쿠라 호텔 하카타 (SAKURA HOTEL HAKATA)\n숙소 전화번호\n+81927916033\n후쿠오카시 주오구 키요카와 2초메 6-5 후쿠오카 일본 810-0005\n체크인\n2027년 3월 16일 화요일\n15:00\n2박\n체크아웃\n2027년 3월 18일 목요일\n10:00",
      2027,
    );
    expect(r.kind).toBe("stay");
    expect(r.code).toBe("1801248898");
    expect(r.location).toBe("후쿠오카시 주오구 키요카와 2초메 6-5 후쿠오카 일본 810-0005");
    expect(r.start).toBe("2027-03-16T15:00");
    expect(r.end).toBe("2027-03-18T10:00");
  });
  it("에어비앤비: 호스트 이름으로 제목, 예약 코드, 주소", () => {
    const r = parseBookingText(
      "호스트: Makiko 님\n체크인\n3월 21일 (일)\n오후 3:00\n체크아웃\n4월 8일 (목)\n오전 11:00\n찾아가는 방법\n3-chōme-3-10 Nishiawaji\n예약 코드\nHMSEHAS8FJ\n3-chōme-3-10 Nishiawaji neko neko apartment302, Higashiyodogawa Ward, Osaka, Osaka 533-0031, 일본\n주소 복사하기",
      2027,
    );
    expect(r.title).toBe("에어비앤비 — 호스트 Makiko");
    expect(r.code).toBe("HMSEHAS8FJ");
    expect(r.location).toBe("3-chōme-3-10 Nishiawaji neko neko apartment302, Higashiyodogawa Ward, Osaka, Osaka 533-0031, 일본");
    expect(r.start).toBe("2027-03-21T15:00");
    expect(r.end).toBe("2027-04-08T11:00");
  });
});

import { dayHops, moveOn, stayHomeOn } from "@/lib/day-hops";

describe("dayHops — 전체 지도에서 날 사이를 잇는 선", () => {
  const fukuokaHotel = { lat: 33.581, lng: 130.41 };
  const tenjin = { lat: 33.591, lng: 130.399 };
  const hiroshima = { lat: 34.3853, lng: 132.4553 };
  const okayamaHotel = { lat: 34.6609, lng: 133.9202 };

  it("당일치기 다음 날 이동은 숙소에서 출발 (히로시마→오카야마가 아니라 후쿠오카 숙소→오카야마)", () => {
    const hops = dayHops([
      { pins: [fukuokaHotel, tenjin], homeBefore: null, home: fukuokaHotel },
      { pins: [hiroshima], homeBefore: fukuokaHotel, home: fukuokaHotel },
      { pins: [okayamaHotel], homeBefore: fukuokaHotel, home: okayamaHotel },
    ]);
    expect(hops).toEqual([
      [fukuokaHotel, hiroshima], // 당일치기 가는 길
      [hiroshima, fukuokaHotel], // 돌아오는 길
      [fukuokaHotel, okayamaHotel], // 체크아웃하고 이동
    ]);
  });

  it("같은 도시 안에서는 안 잇고, 숙소를 모르면 앞 날 마지막 핀에서", () => {
    expect(dayHops([{ pins: [tenjin], home: fukuokaHotel }, { pins: [tenjin], homeBefore: fukuokaHotel, home: fukuokaHotel }])).toEqual([]);
    expect(dayHops([{ pins: [tenjin] }, { pins: [] }, { pins: [hiroshima] }])).toEqual([[tenjin, hiroshima]]);
  });

  it("stayHomeOn — 그 밤을 덮는 예약의 숙소 (체크아웃 날 밤은 아님)", () => {
    const trip = {
      days: [{ date: "2027-03-16T00:00:00.000Z", items: [{ placeId: 1 }] }],
      bookings: [{ kind: "stay", title: "사쿠라 호텔", startAt: "2027-03-16T15:00:00.000Z", endAt: "2027-03-18T10:00:00.000Z", localTime: true }],
      places: [{ id: 1, name: "Sakura Hotel", category: "stay", lat: 33.58, lng: 130.41 }],
    };
    expect(stayHomeOn(trip, "2027-03-17")?.id).toBe(1); // 이름이 달라도 체크인 날 일정의 숙소
    expect(stayHomeOn(trip, "2027-03-18")).toBe(undefined);
  });
});

describe("moveOn — 그날 어디로 가는지 (숙소 기준)", () => {
  const place = (id: number, name: string, lat: number, lng: number, category = "sight") => ({ id, name, lat, lng, category });
  const stay = (title: string, from: string, to: string) => ({ kind: "stay", title, startAt: `${from}T15:00:00.000Z`, endAt: `${to}T10:00:00.000Z`, localTime: true });
  const trip = {
    timezone: "Asia/Tokyo",
    places: [
      place(1, "후쿠오카 호텔", 33.581, 130.41, "stay"),
      place(2, "오호리 공원", 33.5861, 130.3763),
      place(3, "히로시마 평화공원", 34.3955, 132.4536),
      place(4, "오카야마 호텔", 34.6609, 133.9202, "stay"),
      place(5, "고라쿠엔", 34.6679, 133.9361),
      place(6, "돗토리 호텔", 35.4935, 134.2282, "stay"),
    ],
    days: [
      { date: "2027-03-16T00:00:00.000Z", items: [{ placeId: 1 }] },
      { date: "2027-03-17T00:00:00.000Z", items: [{ placeId: 3 }] }, // 당일치기
      { date: "2027-03-18T00:00:00.000Z", items: [{ placeId: 2 }, { placeId: 4 }] }, // 아침 후쿠오카 → 오카야마
      { date: "2027-03-19T00:00:00.000Z", items: [{ placeId: 5 }, { placeId: 6 }] }, // 아침 오카야마 → 돗토리
      { date: "2027-03-20T00:00:00.000Z", items: [] },
    ],
    bookings: [stay("후쿠오카 호텔", "2027-03-16", "2027-03-18"), stay("오카야마 호텔", "2027-03-18", "2027-03-19"), stay("돗토리 호텔", "2027-03-19", "2027-03-21")],
  };
  it("당일치기 · 이동하는 날 · 머무는 날", () => {
    expect(moveOn(trip, "2027-03-16")).toBe(null);
    expect(moveOn(trip, "2027-03-17")).toBe("히로시마 당일치기");
    expect(moveOn(trip, "2027-03-18")).toBe("오카야마로 이동"); // 예전엔 "후쿠오카로 이동"
    expect(moveOn(trip, "2027-03-19")).toBe("돗토리로 이동"); // 예전엔 "오카야마로 이동"
    expect(moveOn(trip, "2027-03-20")).toBe(null);
  });
  it("숙소 예약이 없으면 그날 장소의 지역이 바뀌는 날", () => {
    const noStay = { ...trip, bookings: [] };
    expect(moveOn(noStay, "2027-03-17")).toBe("히로시마로 이동");
    expect(moveOn(noStay, "2027-03-20")).toBe(null);
  });
});


describe("sakuraTrip — 꽃구경 명소는 만개 때 있는 도시", () => {
  it("후쿠오카(개화 전)에서 시작해 오사카에서 만개를 맞으면 오사카", () => {
    const fukuoka = { lat: 33.59, lng: 130.4 };
    const osaka = { lat: 34.69, lng: 135.5 };
    const dates = ["2027-03-16", "2027-03-17", "2027-03-28", "2027-04-03", "2027-04-05"];
    expect(sakuraTrip(dates, (iso) => (iso < "2027-03-20" ? fukuoka : osaka))?.city).toBe("오사카");
    expect(sakuraTrip(["2027-03-16"], () => fukuoka)?.city).toBe("후쿠오카");
  });
});

import { noHoursThatDay as noHoursOn, closedOn as closedOnDay } from "@/lib/weekday-notes";

describe("영업시간 — 휴무와 한 줄에 적은 메모", () => {
  it("'휴무: 일 · 영업: 9:00-18:00' 의 월요일은 영업일 (휴무 요일을 영업 요일로 읽지 않음)", () => {
    const n = "휴무: 일 · 영업: 9:00-18:00";
    expect(noHoursOn(n, "2027-03-22")).toBe(false); // 월
    expect(closedOnDay(n, "2027-03-21")).toBe(true); // 일
    expect(noHoursOn("영업: 화~일 11-21", "2027-03-22")).toBe(true); // 요일을 적은 영업시간은 그대로
  });
});

import { freeCancelUntil, freeCancelDaysLeft } from "@/lib/booking-time";
describe("freeCancelUntil", () => {
  it("메모의 무료 취소 기한을 예약 시작 이전 날짜로", () => {
    expect(freeCancelUntil("아고다 · 무료 취소 3/10 23:59까지", "2027-03-16")).toBe("2027-03-10");
    expect(freeCancelUntil("3월 10일까지 무료 취소", "2027-03-16")).toBe("2027-03-10");
    // 1월 숙박의 12월 마감은 전해
    expect(freeCancelUntil("무료취소: 12.28", "2027-01-05")).toBe("2026-12-28");
    expect(freeCancelUntil("환불 불가", "2027-03-16")).toBe(null);
    expect(freeCancelUntil("무료 취소 불가 · 3/10 결제", "2027-03-16")).toBe(null);
    expect(freeCancelUntil(null, "2027-03-16")).toBe(null);
  });
  it("지난 마감은 null, 남았으면 일수", () => {
    const b = { kind: "stay", startAt: "2027-03-16T15:00:00.000Z", endAt: null, localTime: true, notes: "무료 취소 3/10까지" };
    expect(freeCancelDaysLeft(b, "2027-03-07")?.left).toBe(3);
    expect(freeCancelDaysLeft(b, "2027-03-10")?.left).toBe(0);
    expect(freeCancelDaysLeft(b, "2027-03-11")).toBe(null);
  });
});

describe("parseBookingText 무료 취소 줄", () => {
  it("취소 기한을 체크인으로 읽지 않고 메모로", () => {
    const r = parseBookingText("사쿠라 호텔 하카타\n무료 취소: 3월 10일 23:59까지\n체크인 3월 16일 15:00\n체크아웃 3월 18일 10:00", 2027);
    expect(r.start).toBe("2027-03-16T15:00");
    expect(r.end).toBe("2027-03-18T10:00");
    expect(r.notes).toBe("무료 취소 3/10까지");
  });
});

describe("ics 무료 취소 마감", () => {
  it("label 이 있으면 그 이름의 종일 일정", () => {
    const ics = bookingsToIcs("t", [], new Date("2026-12-12T00:00:00Z"), [{ id: 3, title: "사쿠라 호텔", date: "2027-03-10", label: "무료 취소 마감" }]);
    expect(ics).toContain("SUMMARY:⏰ 사쿠라 호텔 무료 취소 마감");
    expect(ics).toContain("UID:gotrip-cancel-3@gotrip");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270310");
  });
});

import { withinReach } from "@/lib/day-hops";
describe("withinReach", () => {
  it("그날 밤 숙소가 다른 도시면 false, 숙소를 모르면 true", () => {
    const trip = {
      days: [{ date: "2027-03-17", items: [] }, { date: "2027-03-18", items: [] }, { date: "2027-04-08", items: [] }],
      bookings: [
        { kind: "stay", title: "후쿠오카 호텔", startAt: "2027-03-16T15:00:00.000Z", endAt: "2027-03-18T10:00:00.000Z", localTime: true },
        { kind: "stay", title: "오카야마 호텔", startAt: "2027-03-18T16:00:00.000Z", endAt: "2027-03-19T10:00:00.000Z", localTime: true },
      ],
      places: [
        { id: 1, name: "후쿠오카 호텔", category: "stay", lat: 33.59, lng: 130.42 },
        { id: 2, name: "오카야마 호텔", category: "stay", lat: 34.66, lng: 133.92 },
      ],
    };
    const ohori = { lat: 33.586, lng: 130.376 };
    expect(withinReach(trip, ohori, "2027-03-17")).toBe(true);
    expect(withinReach(trip, ohori, "2027-03-18")).toBe(false);
    expect(withinReach(trip, ohori, "2027-04-08")).toBe(true);
  });
});

import { stayMinutes } from "@/app/(app)/trips/[id]/plan-view-helpers";
describe("stayMinutes", () => {
  it("안 적으면 2시간, 다음 일정이 더 이르면 그때까지, 적었으면 그대로", () => {
    const items = [
      { startTime: "11:00", durationMin: null },
      { startTime: null, durationMin: null },
      { startTime: "12:30", durationMin: 45 },
      { startTime: "15:00", durationMin: null },
    ];
    expect(stayMinutes(items, 0)).toBe(90);
    expect(stayMinutes(items, 1)).toBe(null);
    expect(stayMinutes(items, 2)).toBe(45);
    expect(stayMinutes(items, 3)).toBe(120);
  });
});

describe("stayHomeOn 이름이 조금 다른 숙소", () => {
  it("체크인 날 일정에 없어도 이름이 포함 관계면 그 숙소", () => {
    const trip = {
      days: [{ date: "2027-03-16", items: [] }],
      bookings: [{ kind: "stay", title: "사쿠라 호텔 하카타", startAt: "2027-03-16T15:00:00.000Z", endAt: "2027-03-18T10:00:00.000Z", localTime: true }],
      places: [
        { id: 1, name: "돗토리 호텔", category: "stay", lat: 35.5, lng: 134.2 },
        { id: 2, name: "사쿠라 호텔 하카타 (Sakura Hotel Hakata)", category: "stay", lat: 33.59, lng: 130.42 },
      ],
    };
    expect(stayHomeOn(trip, "2027-03-17")?.id).toBe(2);
    expect(stayHomeOn({ ...trip, bookings: [{ ...trip.bookings[0], title: "" }] }, "2027-03-17")).toBe(undefined);
  });
});

describe("weatherRegions 빈 날", () => {
  it("먼 당일치기 다음의 빈 날은 그날 묵는 숙소 지역", () => {
    const trip = {
      days: [
        { date: "2027-03-16", items: [{ placeId: 1 }] },
        { date: "2027-03-17", items: [{ placeId: 3 }] }, // 히로시마 당일치기
        { date: "2027-03-18", items: [] }, // 후쿠오카에서 쉬는 날
      ],
      bookings: [{ kind: "stay", title: "후쿠오카 호텔", startAt: "2027-03-16T15:00:00.000Z", endAt: "2027-03-20T10:00:00.000Z", localTime: true }],
      places: [
        { id: 1, name: "후쿠오카 호텔", category: "stay", lat: 33.59, lng: 130.42 },
        { id: 3, name: "평화기념공원", category: null, lat: 34.39, lng: 132.45 },
      ],
    };
    const regions = weatherRegions(trip);
    expect(regions.find((r) => r.dates.includes("2027-03-18"))?.lat).toBe(33.6);
    // 예약 정보가 없으면 예전처럼 앞날
    expect(weatherRegions({ ...trip, bookings: undefined }).find((r) => r.dates.includes("2027-03-18"))?.lat).toBe(34.4);
  });
});

import { moveInfo } from "@/lib/day-hops";
describe("moveInfo", () => {
  it("숙소를 옮기는 날은 어젯밤 숙소 → 오늘 밤 숙소", () => {
    const trip = {
      days: [{ date: "2027-03-17", items: [] }, { date: "2027-03-18", items: [] }],
      bookings: [
        { kind: "stay", title: "후쿠오카 호텔", startAt: "2027-03-16T15:00:00.000Z", endAt: "2027-03-18T10:00:00.000Z", localTime: true },
        { kind: "stay", title: "오카야마 호텔", startAt: "2027-03-18T16:00:00.000Z", endAt: "2027-03-19T10:00:00.000Z", localTime: true },
      ],
      places: [
        { id: 1, name: "후쿠오카 호텔", category: "stay", lat: 33.59, lng: 130.42 },
        { id: 2, name: "오카야마 호텔", category: "stay", lat: 34.66, lng: 133.92 },
      ],
    };
    const m = moveInfo(trip, "2027-03-18");
    expect(m?.label).toBe("오카야마로 이동");
    expect(m?.from?.lat).toBe(33.59);
    expect(m?.to?.lat).toBe(34.66);
  });
});

describe("parseRecord — 단축어가 붙인 금액·메모", () => {
  it("record=1 일 때만, 배열·빈 값은 버림", () => {
    expect(parseRecord({ record: "1", amount: " 540 ", memo: "로손", cash: "1" })).toEqual({ amount: "540", memo: "로손", cash: true });
    expect(parseRecord({ amount: "540" })).toBeNull();
    expect(parseRecord({ record: "1", amount: ["1", "2"], memo: " " })).toEqual({ amount: undefined, memo: undefined, cash: false });
  });
});

describe("parseSpot", () => {
  const maps = "https://maps.app.goo.gl/abc?g_st=ic";
  it("공유 글에서 이름과 링크를 나눔", () => {
    expect(parseSpot({ spot: "1", text: `551 蓬莱 本店\n${maps}` })).toEqual({ name: "551 蓬莱 本店", link: maps });
    expect(parseSpot({ spot: "1", url: maps })).toEqual({ name: "", link: maps });
    expect(parseSpot({ spot: "1", title: "난바 맛집 10곳", text: "https://blog.example.com/1", url: "" })).toEqual({ name: "난바 맛집 10곳", link: "https://blog.example.com/1" });
    expect(parseSpot({ spot: "1", text: "지유켄" })).toEqual({ name: "지유켄", link: null });
  });
  it("아니면 null", () => {
    expect(parseSpot({ spot: "1" })).toBeNull();
    expect(parseSpot({ text: maps })).toBeNull();
  });
});

describe("Apple 지도 링크", () => {
  it("이름·좌표·주소를 읽음", () => {
    const now = `https://maps.apple.com/place?address=${encodeURIComponent("大阪市中央区難波3-6-3")}&coordinate=34.6652,135.5013&name=${encodeURIComponent("551 蓬莱")}&place-id=I123`;
    expect(looksLikeMapsUrl(now) && isAllowedMapsUrl(now)).toBe(true);
    expect(parseMapsUrl(now)).toEqual({ name: "551 蓬莱", lat: 34.6652, lng: 135.5013, address: "大阪市中央区難波3-6-3" });
    expect(parseMapsUrl("https://maps.apple.com/?ll=34.6652,135.5013&q=Horai&t=m")).toEqual({ name: "Horai", lat: 34.6652, lng: 135.5013 });
    expect(parseMapsUrl("https://maps.apple.com/?q=34.6652,135.5013")).toEqual({ name: null, lat: 34.6652, lng: 135.5013 });
    expect(parseMapsUrl("https://maps.apple.com/place?place-id=I123")).toBeNull();
    expect(looksLikeMapsUrl("https://maps.apple/p/abc") && isAllowedMapsUrl("https://maps.apple/p/abc")).toBe(true);
    expect(isAllowedMapsUrl("https://maps.apple.com.evil.com/p") || looksLikeMapsUrl("https://maps.apple.evil.com/p")).toBe(false);
  });
});
