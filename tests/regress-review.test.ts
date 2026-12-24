import { describe, it } from "node:test";
import { expect } from "./expect";
import { closedOn, openHours, noHoursThatDay } from "@/lib/weekday-notes";
import { parseBookings, parseBookingText } from "@/lib/booking-parse";
import { fillStartTimes } from "@/lib/day-plan";

const hrs = (notes: string, date?: string) => openHours(notes, date).map((r) => `${r.open / 60}-${r.close / 60}`).join(" ");
const jan = (notes: string) => Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => closedOn(notes, `2027-01-${String(d).padStart(2, "0")}`)).join();
const book = (t: string) => parseBookingText(t, 2026, "2026-12-20");

describe("메모·예약 메일 읽기 되짚기", () => {
  it("닫는 시각에만 오전/오후가 적힌 영업시간", () => {
    const cases: [string, string][] = [
      ["영업 9:00~오후 10:00", "9-22"], ["영업 8:00~오후 9:00", "8-21"], ["Open 9:00 - 10:00 PM", "9-22"], ["영업 12:00~오전 2:00", "12-26"], ["営業 11:00〜午前1:00", "11-25"],
      ["Open 5:30–10 PM", "17.5-22"], ["런치 11:30~오후 2:30, 디너 5:30~오후 10:00", "11.5-14.5 17.5-22"], ["영업 1:00~오후 6:00", "13-18"], ["영업 7:00~오후 9:00", "7-21"], ["영업 6:00~오후 3:00", "6-15"], ["영업 5:00~오후 9:00", "5-21"], ["영업 오후 5:30~10:00", "17.5-22"], ["Open 11 - 2 PM", "11-14"], ["Open 6 - 11 AM", "6-11"], ["Open 5 - 1 AM", "17-25"],
      ["영업 11:00-21:00 시간 변동 가능", "11-21"], ["영업 10:00~18:30분", "10-18.5"], ["관람 1~2시간", ""], ["관람 1~2 시간", ""], ["오픈 10-20분 전", ""], ["런치 1~2만원", ""], ["영업 11시~21시", "11-21"],
    ];
    for (const [t, want] of cases) expect(`${t} ${hrs(t)}`).toBe(`${t} ${want}`);
  });
  it("쉼표로 이은 몇째 주", () => {
    const cases: [string, string][] = [
      ["매월 둘째, 넷째 일요일 휴무", "10,24"], ["매달 첫째, 셋째 월요일 휴무", "4,18"], ["2, 4째주 일요일 휴무", "10,24"], ["매월 2, 4번째 수요일 휴무", "13,27"],
      ["第1、3月曜日定休", "4,18"], ["第2,4水曜日定休", "13,27"], ["第1、第3月曜日定休", "4,18"], ["영업 10-22, 3째주 화요일 휴무", "19"], ["영업 11-21, 4째주 월 휴무", "25"], ["휴무: 월, 화", "4,5,11,12,18,19,25,26"], ["毎週月曜・第3火曜 定休", "4,11,18,19,25"],
    ];
    for (const [t, want] of cases) expect(`${t} ${jan(t)}`).toBe(`${t} ${want}`);
  });
  it("요일이 한 끼니에만 걸린 영업시간·나머지", () => {
    const [mon, sat] = ["2027-01-18", "2027-01-16"];
    for (const t of ["ランチ 平日 11:30-14:00、ディナー 17:30-22:00", "런치 월~금 11:30~14:00, 디너 17:30~22:00"]) expect([hrs(t, sat), hrs(t, mon)]).toEqual(["17.5-22", "11.5-14 17.5-22"]);
    for (const t of ["ランチ 平日 11:30-14:00、土日祝 11:30-15:00、ディナー 17:30-22:00", "런치 평일 11:30-14:00, 주말 11:30-15:00, 디너 17:30-22:00"]) expect([hrs(t, sat), hrs(t, mon)]).toEqual(["11.5-15 17.5-22", "11.5-14 17.5-22"]);
    expect(hrs("런치 11:30-14:00, 주말 11:00-15:00, 디너 17:30-22:00", mon)).toBe("11.5-14 17.5-22");
    for (const t of ["영업 금·토 11:00-23:00, 나머지 11:00-21:00", "영업 금·토 11:00-23:00, 그 외 11:00-21:00"]) expect([hrs(t, sat), hrs(t, mon)]).toEqual(["11-23", "11-21"]);
    // 요일이 앞에 있으면 뒤 구간까지
    expect(noHoursThatDay("영업 화~일 런치 11:30-14:30, 디너 17:30-22:00", mon)).toBe(true);
    expect(noHoursThatDay("영업 화~일 11:30-14:30, 17:30-22:00", mon)).toBe(true);
  });
  it("식당 메일의 예약일은 가는 날", () => {
    expect(book("캐치테이블 예약 확정\n스시 하루\n예약일: 2026.12.28(월) 19:00\n인원: 2명\n취소 가능 기한: 2026.12.27 19:00").start).toBe("2026-12-28T19:00");
    expect(book("ご予約ありがとうございます\n予約日: 2026年12月28日 19:00\n2名\nキャンセル期限: 2026年12月27日 17:00").start).toBe("2026-12-28T19:00");
    expect(book("예약일 2026. 12. 28. (월) 오전 10:00\n결제일 2026. 12. 21.\n취소 수수료: 12월 26일부터 50%\n인원 2명").start).toBe("2026-12-28T10:00");
    expect(book("예약일: 2026-12-28 18:30\n인원: 2명\n쿠폰 유효기간 2027-01-31까지").start).toBe("2026-12-28T18:30");
    const at = (t: string) => [book(t).start, book(t).end];
    expect(at("교토 버스투어 바우처\n예약일: 2026-12-30\n투어일: 2027-01-05")).toEqual(["2027-01-05T09:00", undefined]);
    expect(at("ホテル京阪\n予約日 2026/12/30\n宿泊日 2027/01/05 (1泊)")).toEqual(["2027-01-05T15:00", "2027-01-06T11:00"]);
    expect(at("오사카 체험 바우처\n예약일 2026-12-30 14:20\n참가일 2027-01-05 08:30")).toEqual(["2027-01-05T08:30", undefined]);
    expect(at("오사카 주유패스 이용권\n예약일 2026-12-21\n유효기간 2026-12-28 ~ 2027-01-31")[0]).toBe("2026-12-28T09:00");
    expect(at("체험 예약 확정\n예약일시: 2026-12-28 10:00\n인원 2명\n바우처 유효기간: 2027-01-31까지")[0]).toBe("2026-12-28T10:00");
    expect(at("ご予約確定\n店名: 鮨 さくら\n予約日時 2026年12月28日 19:00\n2名様\nギフト券の有効期限 2027年3月31日")[0]).toBe("2026-12-28T19:00");
    expect(at("하루카 특급 e-ticket\n구매일 2026-12-01\n유효기간 2027-03-01까지 교환\n이용일 2026-12-05")[0]!.slice(0, 10)).toBe("2026-12-05");
    expect(at("유니버설 스튜디오 재팬 입장권\n이용일: 2026-12-28\n유효기간: 2026-12-28 ~ 2027-01-31")).toEqual(["2026-12-28T09:00", undefined]);
    expect(at("투어 확정\n예약일시: 2026-12-28 09:00\n투어 일정 변경은 2026-12-26까지 가능\n인원 2명")[0]).toBe("2026-12-28T09:00");
    // 이용일이 따로 있으면 예약일은 예약한 날
    expect(book("유니버설 스튜디오 입장권\n예약일: 2026-12-21 10:00\n이용일: 2026-12-28").start).toBe("2026-12-28T09:00");
  });
  it("가게 이름 하루카·사쿠라는 열차가 아님", () => {
    for (const t of ["Reservation confirmed\nSushi Haruka\n28 Dec 2026 19:00\n2 guests", "Reservation\nYakiniku Sakura\n2026-12-28 19:00\nparty of 2", "스시 사쿠라 2호점\n12월 28일 19:00\n인원 2명", "焼肉 さくら 2号店\n12月28日 19:00\n2名"])
      expect(book(t).kind === "transport").toBe(false);
    expect(book("Shinkansen ticket\nNOZOMI 23\n2026-12-28 10:00").title).toBe("NOZOMI 23号");
    expect(book("新幹線 のぞみ23号\n12月28日 東京 10:00発 京都 12:15着").title).toBe("のぞみ 23号 東京→京都");
    expect([book("KTX 101 / 5호차 3A\n12월 28일 10:00").title, book("KTX 101 - 서울→부산\n12월 28일 10:00").title]).toEqual(["KTX 101호", "KTX 101호"]);
    expect(book("노조미 23호 7호차 5A\n12월 28일 10:00").title).toBe("노조미 23호");
  });
  it("편명이 한곳에 모인 왕복", () => {
    for (const t of ["인천 ICN 출발 12/20 08:00 KIX 도착 09:50\nKIX 출발 01/18 11:00 ICN 도착 12:50\n7C1302, 7C1301", "2026-12-20 인천(ICN) 08:00 - 오사카(KIX) 09:50\n2027-01-18 오사카(KIX) 11:00 - 인천(ICN) 13:00\n7C1302 / 7C1301"])
      expect(parseBookings(t, 2026, "2026-12-20").map((b) => [b.kind, b.title, b.code, b.start])).toEqual([["flight", "ICN → KIX", "7C1302", "2026-12-20T08:00"], ["flight", "KIX → ICN", "7C1301", "2027-01-18T11:00"]]);
  });
  it("오늘 빈칸 둘에 같은 시각을 넣지 않음", () => {
    const t = (id: number, startTime: string | null = null, visitedAt: string | null = null) => ({ id, startTime, durationMin: null, visitedAt });
    expect([...fillStartTimes([t(1, "10:00", "x"), t(2), t(3, "12:00", "x"), t(4)], () => 10, undefined, "15:00")]).toEqual([[4, "15:10"]]);
  });
});
