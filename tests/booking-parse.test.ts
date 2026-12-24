import { describe, it } from "node:test";
import { expect } from "./expect";
import { parseBookings, parseBookingText } from "@/lib/booking-parse";

describe("parseBookingText", () => {
  it("숙소 단어가 없는 이름은 체크인 줄 앞의 줄에서 (Booking.com)", () => {
    const r = parseBookingText(
      "Booking.com\n확인 번호: 4321.987.654\nPIN 코드: 1234\n도미인 프리미엄 난바\n체크인\n3월 20일 (토)\n15:00부터\n체크아웃\n3월 25일 (목)\n11:00까지",
      2027,
    );
    expect(r.title).toBe("도미인 프리미엄 난바");
    expect(r.end).toBe("2027-03-25T11:00");
  });
  it("체크인엔 시각, 체크아웃은 날짜만 (じゃらん) — 체크아웃 11:00", () => {
    const r = parseBookingText(
      "予約番号：0AB12CD3\n宿名：ホテル日航奈良\nチェックイン日：2027年3月25日(木) 15:00\nチェックアウト日：2027年3月27日(土)\n住所：〒630-8122 奈良県奈良市三条本町8-1",
      2027,
    );
    expect(r.start).toBe("2027-03-25T15:00");
    expect(r.end).toBe("2027-03-27T11:00");
  });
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
    expect(r.title).toBe("のぞみ 21号 新大阪→東京");
    expect(r.notes).toBe("7호차 5A");
    expect(r.start).toBe("2026-12-20T10:03");
    expect(r.end).toBe("2026-12-20T12:33");
  });
  it("reads a smartEX style ticket with stations in parentheses", () => {
    const r = parseBookingText("乗車日：3月16日\n列車名：のぞみ123号\n東京（10:00発）→京都（12:15着）\n8号車 12番E席", 2027);
    expect(r.title).toBe("のぞみ 123号 東京→京都");
    expect(r.start).toBe("2027-03-16T10:00");
    expect(r.end).toBe("2027-03-16T12:15");
  });
  it("takes the route from airport codes in parentheses", () => {
    const r = parseBookingText("[제주항공] 예약번호 ABC123 7C1302 인천(ICN) 12월 5일 08:00 → 오사카/간사이(KIX) 12월 5일 09:50", 2026);
    expect(r.kind).toBe("flight");
    expect(r.title).toBe("ICN → KIX");
    expect(r.code).toBe("7C1302");
  });
});

describe("parseBookingText flight route without an arrow", () => {
  it("takes two known airport codes in order of appearance (제주항공)", () => {
    const r = parseBookingText("제주항공 7C1401\n2027.04.09(금) 14:10 오사카(간사이) KIX 출발\n2027.04.09(금) 16:05 서울(인천) ICN 도착\n예약번호: K9XY2Z", 2026);
    expect(r.kind).toBe("flight");
    expect(r.title).toBe("KIX → ICN");
    expect(r.start).toBe("2027-04-09T14:10");
    expect(r.end).toBe("2027-04-09T16:05");
  });
});

describe("parseBookingText tickets", () => {
  it("reads an admission ticket voucher (Klook·KKday)", () => {
    const k = parseBookingText("Klook 예약 확정\n유니버설 스튜디오 재팬 1일 입장권\n이용일: 2027년 3월 30일\n예약 번호: KLK12345678", 2026);
    expect(k.kind).toBe("activity");
    expect(k.title).toBe("유니버설 스튜디오 재팬 1일 입장권");
    expect(k.code).toBe("KLK12345678");
    expect(k.start).toBe("2027-03-30T09:00");
    const d = parseBookingText("teamLab Botanical Garden Osaka\n날짜: 2027/03/26 18:30\n바우처 번호 : 26KK123456", 2026);
    expect(d.kind).toBe("activity");
    expect(d.title).toBe("teamLab Botanical Garden Osaka");
    expect(d.code).toBe("26KK123456");
    expect(d.start).toBe("2027-03-26T18:30");
  });
});

describe("parseBookingText bus and English ticket", () => {
  it("reads a highway bus booking as transport", () => {
    const r = parseBookingText("윌러 익스프레스 고속버스\n3월 21일 08:30 돗토리역 출발 → 11:45 오사카 우메다 도착\n예약번호 W12345678", 2027);
    expect(r.kind).toBe("transport");
    expect(r.title).toBe("윌러 익스프레스 고속버스");
    expect(r.code).toBe("W12345678");
    expect(r.start).toBe("2027-03-21T08:30");
    expect(r.end).toBe("2027-03-21T11:45");
  });
  it("keeps a restaurant mail that mentions a bus stop as a restaurant", () => {
    const r = parseBookingText("[캐치테이블] 예약 확정\n매장명: 야키니쿠 만푸쿠\n3월 24일 (수) 오후 7:00\n인원: 2명\n버스 정류장 바로 앞", 2027);
    expect(r.kind).toBe("activity");
    expect(r.title).toBe("야키니쿠 만푸쿠");
  });
  it("labels KTX with 호 and reads 'Order No'", () => {
    expect(parseBookingText("KTX 123 서울 → 부산\n2027년 3월 15일 08:00 ~ 10:40", 2026).title).toBe("KTX 123호");
    expect(parseBookingText("Osaka Castle Museum e-Ticket\n2027/03/23\nOrder No: 55512345", 2026).code).toBe("55512345");
  });
  it("reads an English day pass", () => {
    const r = parseBookingText("Universal Studios Japan\n1 Day Studio Pass\nDate of visit: Mar 30, 2027\nBooking No. 123456789012", 2026);
    expect(r.kind).toBe("activity");
    expect(r.title).toBe("Universal Studios Japan");
    expect(r.start).toBe("2027-03-30T09:00");
  });
});

describe("parseBookingText anchor", () => {
  it("puts a lone January return flight after a December trip start", () => {
    const r = parseBookingText("7C1301 KIX → ICN 1월 3일 12:00 - 14:00", 2026, "2026-12-05");
    expect(r.start).toBe("2027-01-03T12:00");
  });
  it("moves every year-less date into the trip's year (Airbnb, 내년 3월 여행)", () => {
    const r = parseBookingText("예약이 확정되었습니다\n오사카 아파트 302호\n체크인\n3월 21일 (일)\n오후 4:00\n체크아웃\n4월 8일 (목)\n오전 10:00\n예약 코드\nHMABCD1234", 2026, "2027-03-16");
    expect(r.start).toBe("2027-03-21T16:00");
    expect(r.end).toBe("2027-04-08T10:00");
    expect(r.code).toBe("HMABCD1234");
  });
  it("keeps dates near the trip start as they are", () => {
    const r = parseBookingText("7C1302 ICN → KIX 12월 5일 08:00 - 09:50", 2026, "2026-12-05");
    expect(r.start).toBe("2026-12-05T08:00");
  });
});

describe("parseBookingText Japanese & OTA hotel mails", () => {
  it("reads a Rakuten Travel confirmation", () => {
    const r = parseBookingText("予約番号：RY1234567\n宿泊施設名：ホテル京阪 なんば\n住所：大阪府大阪市浪速区難波中2-2-2\nチェックイン：2026年12月20日(日) 15:00\nチェックアウト：2026年12月22日(火) 10:00", 2026);
    expect(r.kind).toBe("stay");
    expect(r.title).toBe("ホテル京阪 なんば");
    expect(r.location).toBe("大阪府大阪市浪速区難波中2-2-2");
    expect(r.end).toBe("2026-12-22T10:00");
  });
  it("turns 'n泊' into a checkout date", () => {
    const r = parseBookingText("宿名 京の宿 嵐山旅館\n宿泊日 2026/12/24 から 2泊\nチェックイン 16:00～\n予約番号 0X1Y2Z3", 2026);
    expect(r.title).toBe("京の宿 嵐山旅館");
    expect(r.start).toBe("2026-12-24T16:00");
    expect(r.end).toBe("2026-12-26T11:00");
  });
  it("drops greeting text from the title and keeps dotted confirmation numbers", () => {
    const r = parseBookingText("Your booking is confirmed! Hotel Gracery Shinjuku\nCheck-in Sat 5 Dec 2026 from 15:00\nCheck-out Sun 3 Jan 2027 until 11:00\nConfirmation number: 4567.890.123", 2026);
    expect(r.title).toBe("Hotel Gracery Shinjuku");
    expect(r.code).toBe("4567.890.123");
  });
});

describe("parseBookingText title with exclamation", () => {
  it("keeps names that contain '!' and strips only greetings", () => {
    expect(parseBookingText("Hotel Wow! Shinjuku\nCheck-in 5 Dec 2026 15:00", 2026).title).toBe("Hotel Wow! Shinjuku");
    expect(parseBookingText("Your booking is confirmed! Hotel Gracery Shinjuku\nCheck-in 5 Dec 2026 15:00", 2026).title).toBe("Hotel Gracery Shinjuku");
  });
});

describe("parseBookingText restaurant reservation", () => {
  it("reads a Japanese restaurant confirmation (TableCheck style)", () => {
    const r = parseBookingText("ご予約が確定しました\n店舗名：鮨 さいとう\n来店日時：2027年3月15日(月) 19:00\n人数：2名様\n予約番号：TC12345678\n住所：東京都港区六本木1-4-5", 2027);
    expect(r.kind).toBe("activity");
    expect(r.title).toBe("鮨 さいとう");
    expect(r.start).toBe("2027-03-15T19:00");
    expect(r.notes).toBe("2명");
    expect(r.code).toBe("TC12345678");
    expect(r.location).toBe("東京都港区六本木1-4-5");
  });
  it("reads a Korean reservation text", () => {
    const r = parseBookingText("매장명: 팀랩 플래닛\n일시: 3월 20일 14:30\n인원: 2", 2027);
    expect(r.kind).toBe("activity");
    expect(r.title).toBe("팀랩 플래닛");
    expect(r.start).toBe("2027-03-20T14:30");
  });
  it("still treats a hotel mail with guest counts as a stay", () => {
    expect(parseBookingText("ホテル名：東横イン\nチェックイン：2027年3月1日\n2名様", 2027).kind).toBe("stay");
  });
});

describe("parseBookingText restaurant — 食べログ style", () => {
  it("detects by ご予約日時 even without a head count", () => {
    const r = parseBookingText("【ご予約内容】\n店名：とんかつ 成蔵\nご予約日時：2027/3/18 11:30", 2027);
    expect(r.kind).toBe("activity");
    expect(r.title).toBe("とんかつ 成蔵");
    expect(r.start).toBe("2027-03-18T11:30");
  });
});

describe("parseBookingText — 흔한 메일 모양", () => {
  const p = (t: string) => {
    const { start, end } = parseBookingText(t, 2026, "2026-12-05");
    return [start, end];
  };
  it("체크인·체크아웃 시간이 범위여도 체크아웃 날짜를 읽음 (부킹닷컴)", () => {
    expect(p("Hotel Nikko Osaka\n체크인 2026년 12월 5일 토요일 (15:00 - 23:00)\n체크아웃 2027년 1월 3일 일요일 (07:00 - 11:00)")).toEqual(["2026-12-05T15:00", "2027-01-03T11:00"]);
    expect(p("ホテル日航\nチェックイン 2026年12月5日 15:00〜24:00\nチェックアウト 2026年12月8日")).toEqual(["2026-12-05T15:00", "2026-12-08T11:00"]);
  });
  it("오후 7시 30분 · 19時30分 (몇 시간·時間 은 시각이 아님)", () => {
    expect(p("매장명: 이자카야 토요\n12월 24일 (목) 오후 7시 30분\n인원 2명")[0]).toBe("2026-12-24T19:30");
    expect(p("店名：焼肉 力丸\nご来店日時 12月24日（木）19時30分\n2時間制 2名様")).toEqual(["2026-12-24T19:30", undefined]);
    expect(p("호스트: Makiko 님\n체크인 12월 5일 (토) 오후 4시\n체크아웃 1월 3일 (일) 오전 10시")).toEqual(["2026-12-05T16:00", "2027-01-03T10:00"]);
  });
  it("여행 전에 결제한 날짜는 예약 날짜가 아님", () => {
    expect(p("결제일 2026-10-02 14:03\n전망대 입장권\n이용일: 2026-12-25 17:30")).toEqual(["2026-12-25T17:30", undefined]);
    expect(p("10월 2일 결제 완료\n이자카야 토요\n12월 24일 오후 7시 예약\n인원 2명")).toEqual(["2026-12-24T19:00", undefined]);
  });
});

describe("왕복 항공권 메일", () => {
  const legs = (t: string) => parseBookings(t, 2026, "2026-12-05").map((p) => [p.title, p.code, p.start, p.end, p.notes]);
  const want = [
    ["ICN → KIX", "KE723", "2026-12-05T09:05", "2026-12-05T11:00", "예약번호 ABC12D"],
    ["KIX → ICN", "KE724", "2027-01-03T12:20", "2027-01-03T14:25", "예약번호 ABC12D"],
  ];
  it("가는 편·돌아오는 편을 나눔 (편명이 구간 앞)", () => {
    expect(legs("예약번호 ABC12D\n가는 편 KE723 ICN → KIX\n2026년 12월 5일 09:05 - 11:00\n오는 편 KE724 KIX → ICN\n2027년 1월 3일 12:20 - 14:25")).toEqual(want);
  });
  it("날짜·편명이 구간 윗줄에 있어도 나눔", () => {
    expect(legs("2026-12-05\nKE723\nICN → KIX\n09:05 11:00\n2027-01-03\nKE724\nKIX → ICN\n12:20 14:25\n예약번호 ABC12D")).toEqual(want);
  });
  it("한 줄에 한 편씩", () => {
    expect(legs("KE723 ICN-KIX 2026/12/05 09:05 11:00\nKE724 KIX-ICN 2027/01/03 12:20 14:25\nBooking reference: ABC12D")).toEqual(want);
  });
  it("편도·숙소는 하나만", () => {
    expect(parseBookings("KE723 ICN → KIX\n2026-12-05 09:05 - 11:00", 2026).length).toBe(1);
    expect(parseBookings("난바 호텔\n체크인 2026-12-05\n체크아웃 2026-12-08", 2026).length).toBe(1);
  });
});
