import { describe, it } from "node:test";
import { expect } from "./expect";
import { symptomPhrase, avoidPhrase, jaTime, readDate, readYen, reservePhrase } from "@/lib/ja-phrase";

describe("readYen", () => {
  it("reads regular and irregular numbers", () => {
    expect(readYen(1980)).toBe("센 큐햐쿠 하치쥬엔");
    expect(readYen(3300)).toBe("산젠 산뱌쿠엔");
    expect(readYen(8860)).toBe("핫센 핫퍄쿠 로쿠쥬엔");
    expect(readYen(610)).toBe("롯퍄쿠 쥬엔");
    expect(readYen(10000)).toBe("이치만엔");
    expect(readYen(25400)).toBe("니만 고센 욘햐쿠엔");
    expect(readYen(120000)).toBe("쥬 니만엔");
    expect(readYen(104)).toBe("햐쿠 요엔");
  });
  it("skips what it cannot read", () => {
    for (const n of [0, -5, 1.5, 100_000_000]) expect(readYen(n)).toBe(null);
  });
});

describe("dates, times and people", () => {
  it("uses the irregular day names", () => {
    expect(readDate(12, 24)).toBe("쥬니가츠 니쥬욧카");
    expect(readDate(4, 1)).toBe("시가츠 츠이타치");
    expect(readDate(9, 19)).toBe("쿠가츠 쥬쿠니치");
    expect(readDate(1, 30)).toBe("이치가츠 산쥬니치");
  });
  it("reads times on a 12-hour clock", () => {
    expect(jaTime("19:30")).toEqual({ local: "午後7時半", reading: "고고 시치지 한" });
    expect(jaTime("12:00").local).toBe("昼の12時");
    expect(jaTime("09:00").reading).toBe("고젠 쿠지");
  });
  it("builds a reservation sentence, naming today and tomorrow", () => {
    expect(reservePhrase({ iso: "2026-12-24", time: "19:00", people: 2, today: "2026-12-22" }).local).toBe(
      "12月24日の午後7時に、二人で予約したいです。空いていますか？",
    );
    expect(reservePhrase({ iso: "2026-12-23", time: "19:00", people: 1, today: "2026-12-22" }).reading.startsWith("아시타노")).toBe(true);
  });
});

describe("avoidPhrase", () => {
  it("lists foods in a fixed order and asks for something without them", () => {
    expect(avoidPhrase(["crab", "shrimp"], { allergy: true, strict: false })!.local).toBe(
      "えび・かにのアレルギーがあります。入っていない料理はありますか？",
    );
    expect(avoidPhrase(["pork"], { allergy: false, strict: true })!.local.includes("少しでも")).toBe(true);
    expect(avoidPhrase([], { allergy: true, strict: false })).toBe(null);
  });
});

describe("symptomPhrase", () => {
  it("증상·언제부터·열·알레르기·장소", () => {
    const p = symptomPhrase({ ids: ["throat", "fever"], since: "yesterday", fever: "38.5", notes: ["penicillin"], at: "pharmacy" })!;
    expect(p.local).toBe("昨日から、発熱・喉の痛みの症状があります。熱は38.5度です。ペニシリンのアレルギーがあります。合う薬はありますか？");
    expect(p.reading.includes("산쥬하치도 고부")).toBe(true);
    // 열을 안 골랐으면 온도도 빼고
    const q = symptomPhrase({ ids: ["tooth"], since: "days", fever: "39", at: "clinic" })!;
    expect(q.local).toBe("2、3日前から、歯の痛みの症状があります。診てもらえますか？");
    expect(symptomPhrase({ ids: [], since: "days", at: "clinic" })).toBe(null);
  });
});
