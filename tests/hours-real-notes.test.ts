import { describe, it } from "node:test";
import { expect } from "./expect";
import { closedDays, closedOn, garbageOn, needsReservation, noHoursThatDay, openHours, outsideHours, parseGarbage } from "@/lib/weekday-notes";
import { buyWord, shopOf } from "@/lib/buy-words";

// 2027-01-04 월 · 01-05 화 · 01-06 수 · 01-09 토 · 01-10 일 · 01-11 월(성인의 날)
const h = (n: string, d?: string) => openHours(n, d).map((r) => `${r.open / 60}-${r.close / 60}`).join(" ");

describe("실제로 옮겨 적는 영업시간·휴무 메모", () => {
  it("여는 요일과 쉬는 요일이 한 토막에 있어도 쉬는 요일만", () => {
    for (const n of ["월~토 11:00-21:00 일요일 휴무", "월~토 11:00-21:00 (일요일 휴무)", "営業時間 月〜土 11:00-21:00 定休日 日曜日", "월~토 11:00-21:00, 일요일 휴무", "월~토 11:00~14:00 17:00~21:00 일요일 휴무", "평일 오전 11:00~오후 9:00 일요일 휴무", "월~토 영업 일요일 휴무"])
      expect([n, closedDays(n)]).toEqual([n, [0]]);
    expect(closedDays("휴무: 월 11:00-21:00")).toEqual([1]);
    expect(closedDays("휴무: 월·화 11:00-21:00")).toEqual([1, 2]);
    expect(closedDays("월요일 휴무 11:00-21:00")).toEqual([1]);
    expect(closedDays("월~금 영업, 토·일 휴무")).toEqual([0, 6]);
    expect(closedDays("영업 11:00-21:00 월요일 휴무")).toEqual([1]);
    expect(closedDays("定休日 月・火")).toEqual([1, 2]);
  });
  it("요일은 뒤 구간까지 이어짐", () => {
    const n = "영업 화~일 11:30-14:30, 17:30-22:00";
    expect(h(n, "2027-01-04")).toBe("");
    expect(noHoursThatDay(n, "2027-01-04")).toBe(true);
    expect(h(n, "2027-01-05")).toBe("11.5-14.5 17.5-22");
    const t = "금요일 11:30~15:00, 17:00~22:00\n토요일 11:30~15:00, 17:00~23:00\n일요일 11:30~15:00";
    expect(h(t, "2027-01-10")).toBe("11.5-15");
    expect(h(t, "2027-01-09")).toBe("11.5-15 17-23");
    expect(h("火曜日\n11時30分～14時30分\n17時30分～22時00分", "2027-01-05")).toBe("11.5-14.5 17.5-22");
    expect(h("영업: 平日 11:00-14:00, 17:00-21:00, 土日祝 10:00-15:00, 17:00-22:00", "2027-01-11")).toBe("10-15 17-22");
    expect(h("영업: 平日 11:00-14:00, 17:00-21:00, 土日祝 10:00-15:00, 17:00-22:00", "2027-01-05")).toBe("11-14 17-21");
    expect(h("영업: 월, 화, 수 11:00-21:00", "2027-01-05")).toBe("11-21");
    expect(h("휴무: 월, 화, 영업 11:00-21:00", "2027-01-06")).toBe("11-21");
    expect(h("휴무: 월 / 영업: 11:00-15:00, 17:00-22:00", "2027-01-06")).toBe("11-15 17-22");
  });
  it("오전·오후를 한쪽에만", () => {
    expect(h("영업 오전 11:30~오후 2:30, 오후 5:30~10:00")).toBe("11.5-14.5 17.5-22");
    expect(h("Open 11:30 AM–2:30 PM, 5:30–10 PM")).toBe("11.5-14.5 17.5-22");
    expect(h("영업 오후 6:00~2:00")).toBe("18-26");
    expect(h("영업 오전 10:00~6:00")).toBe("10-18");
    expect(h("Open 11–2 PM")).toBe("11-14");
    expect(h("영업 오전 11:00~오후 9:00")).toBe("11-21");
    expect(h("午前11時～午後9時 営業")).toBe("11-21");
  });
  it("다음 날 닫음·걸리는 시간·값", () => {
    expect(h("営業 11:30〜14:00、17:00〜翌1:00")).toBe("11.5-14 17-25");
    expect(h("영업 18:00~다음날 1:00")).toBe("18-25");
    expect(h("영업 오후 6:00~다음 날 오전 2:00")).toBe("18-26");
    for (const n of ["관람 1~2시간 소요", "런치 1~2만원", "디너 5-6만원대", "오픈 10-20분 전에 줄서기", "ランチ 1~2千円", "관람 30~40분"]) expect([n, h(n)]).toEqual([n, ""]);
    expect(h("영업 11시~21시")).toBe("11-21");
    expect(h("영업 11시30분~21시30분")).toBe("11.5-21.5");
    expect(h("영업 11-21")).toBe("11-21");
    expect(outsideHours("営業 11:30〜14:00、17:00〜翌1:00", "19:00")).toBe(null);
  });
  it("몇째 주 요일은 그 요일에만", () => {
    for (const n of ["毎週月曜日・第3火曜日 定休", "定休日: 毎週月曜日、第3火曜日", "매주 월요일, 셋째 화요일 휴무", "휴무: 월, 세 번째 화"]) {
      const on = ["2027-01-04", "2027-01-05", "2027-01-18", "2027-01-19", "2027-01-26"].filter((d) => closedOn(n, d));
      expect([n, on]).toEqual([n, ["2027-01-04", "2027-01-18", "2027-01-19"]]);
    }
    expect(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"].filter((d) => closedOn("화요일 휴무 (둘째·넷째)", d))).toEqual(["2027-01-12", "2027-01-26"]);
    expect(["2027-01-05", "2027-01-12", "2027-01-26"].filter((d) => closedOn("두번째 화요일 휴무", d))).toEqual(["2027-01-12"]);
    const wed = ["2027-01-04", "2027-01-06", "2027-01-13", "2027-01-20", "2027-01-27"];
    for (const x of ["첫 번째·세 번째 수요일", "월 2회 (첫째·셋째 수)", "수요일 (첫째, 셋째)", "第1・第3水曜"])
      expect([x, wed.filter((d) => garbageOn(parseGarbage(`쓰레기 — 안 타는 쓰레기: ${x}`), d).length > 0)]).toEqual([x, ["2027-01-06", "2027-01-20"]]);
  });
  it("공휴일엔 여는 가게 · 예약 필요 없음", () => {
    expect(closedOn("月曜定休（祝日の場合は営業）", "2027-01-11")).toBe(false);
    expect(closedOn("월요일 휴무 (공휴일은 영업)", "2027-01-11")).toBe(false);
    expect(closedOn("월요일 휴무 (공휴일은 영업)", "2027-01-04")).toBe(true);
    expect(closedOn("日・祝 定休", "2027-01-11")).toBe(true);
    expect(needsReservation("예약 필요 없음")).toBe(false);
    expect(needsReservation("예약 필요")).toBe(true);
  });
  it("살 것의 세는 말은 물건이 아님", () => {
    for (const [t, ja] of [["물 2박스", "水"], ["귤 1박스", "みかん"], ["딸기 한 박스", "いちご"], ["박스 2개", "段ボール"], ["식기 세제", "食器用洗剤"], ["식기세척기 세제", "食洗機用洗剤"]]) expect([t, buyWord(t)?.ja]).toEqual([t, ja]);
    expect(shopOf("라면 1박스")).toBe("super");
  });
});
