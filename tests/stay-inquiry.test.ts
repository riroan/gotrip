import { describe, it } from "node:test";
import { expect } from "./expect";
import { landingOf } from "@/lib/airport-access";
import { defaultQuestions, inquiryText, QUESTIONS } from "@/lib/stay-inquiry";

describe("숙소에 물어보기", () => {
  it("이미 적어 둔 건 빼고, 밤늦게 내리면 늦은 체크인", () => {
    expect(defaultQuestions(null, false)).toEqual(["total", "limit", "cancel", "wifi", "washer"]);
    expect(defaultQuestions(["세탁기", "와이파이"], true)).toEqual(["total", "limit", "cancel", "late"]);
  });
  it("날짜·박 수와 고른 질문만 번호를 붙여", () => {
    const t = inquiryText({ lang: "ja", name: "긴시초 1K", from: "2027-03-05", to: "2027-04-03", ids: ["washer", "total"] });
    expect(t.includes("2027年3月5日から2027年4月3日まで（29泊）")).toBe(true);
    expect(t.split("\n").filter((l) => /^\d+\. /.test(l)).length).toBe(3);
    expect(t.includes("2. 家賃のほか")).toBe(true); // 고른 순서가 아니라 적어 둔 순서
    const en = inquiryText({ lang: "en", name: "A", from: "2027-03-05", to: "2027-04-03", ids: [] });
    expect(t.includes("긴시초")).toBe(false); // 한글 이름은 안 보냄
    expect(en.includes('"A"')).toBe(true);
    expect(en.includes("March 5, 2027 to April 3, 2027 (29 nights)")).toBe(true);
  });
  it("id 가 겹치지 않음", () => expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length));
  it("여행지에 내리는 편만 봄", () => {
    const days = [{ date: "2027-03-05" }, { date: "2027-03-06" }];
    const f = (endAt: string) => ({ kind: "flight", endAt, localTime: true });
    expect(landingOf({ days, bookings: [f("2027-03-05T21:20:00.000Z")] })).toEqual({ time: "21:20", late: true });
    expect(landingOf({ days, bookings: [f("2027-04-03T22:00:00.000Z")] })).toBe(null);
    expect(landingOf({ days, bookings: [f("2027-03-06T01:10:00.000Z")] })).toEqual({ time: "01:10", late: true });
  });
});
