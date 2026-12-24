import { describe, it } from "node:test";
import { expect } from "./expect";
import { lastTrain } from "@/lib/last-train";

const at = (notes: string | null, wall: string) => lastTrain(notes, wall, "Asia/Tokyo");

describe("lastTrain", () => {
  it("저녁부터 남은 분, 자정을 넘긴 막차는 전날 밤 것", () => {
    expect(at("가까운 역: 난바\n막차: 23:52", "2026-12-22T22:30")).toEqual({ time: "23:52", left: 82 });
    expect(at("막차: 0:12", "2026-12-22T23:42")).toEqual({ time: "0:12", left: 30 });
    expect(at("막차: 0:12", "2026-12-23T00:20")).toEqual({ time: "0:12", left: -8 });
    expect(at("막차 24:05", "2026-12-22T23:05")).toEqual({ time: "24:05", left: 60 });
  });
  it("평일·주말(공휴일) 따로 — 새벽은 전날 기준", () => {
    const n = "막차: 평일 0:05 / 주말 23:48";
    expect(at(n, "2026-12-25T23:00")?.time).toBe("0:05"); // 금
    expect(at(n, "2026-12-26T00:03")?.left).toBe(2); // 토 새벽 = 금요일 밤
    expect(at(n, "2026-12-26T23:00")?.time).toBe("23:48");
    expect(at(n, "2027-01-01T23:00")?.time).toBe("23:48"); // 설날(금)
    expect(at("막차: 평일 0:05", "2026-12-26T23:00")).toBe(null);
  });
  it("연말연시는 평일이어도 휴일 시간표, 섣달그믐 밤엔 끊겼다고 하지 않음", () => {
    const n = "막차: 평일 0:05 / 주말 23:48";
    expect(at(n, "2026-12-29T23:00")?.time).toBe("0:05");
    expect(at(n, "2026-12-30T23:00")?.time).toBe("23:48");
    expect(at(n, "2026-12-31T23:00")?.time).toBe("23:48");
    expect(at(n, "2027-01-01T00:30")).toBe(null);
  });
  it("낮·빈 칸·메모 없음은 null", () => {
    expect(at("막차: 23:52", "2026-12-22T14:00")).toBe(null);
    expect(at("막차: \n영사콜센터: 02", "2026-12-22T23:00")).toBe(null);
    expect(at(null, "2026-12-22T23:00")).toBe(null);
  });
  it("요일이 앞줄·글자·괄호로 적혀 있어도 그날 것", () => {
    const sat = "2026-12-19T23:30";
    const mon = "2026-12-21T23:30";
    for (const n of ["평일 막차 0:05\n주말 막차 23:48", "막차: 월~금 0:05 / 토 23:48 / 일 23:30", "막차: 23:48(주말) / 0:05(평일)", "평일 막차: 0:05 / 주말 막차: 23:48", "평일 막차 0:05 / 土休日 23:48"]) {
      expect(at(n, sat)).toEqual({ time: "23:48", left: 18 });
      expect(at(n, mon)).toEqual({ time: "0:05", left: 35 });
    }
    expect(at("막차: 월~금 0:05 / 토 23:48 / 일 23:30", "2027-01-01T23:00")?.time).toBe("23:30"); // 공휴일 = 일요일
    expect(at("막차: 23:52 / 주말 23:30", mon)?.time).toBe("23:52");
    expect(at("막차: 일반 열차 23:52", mon)?.time).toBe("23:52");
  });
  it("오후 표기·딴 얘기 줄·첫차", () => {
    expect(at("막차: 오후 11:52", "2026-12-21T09:30")).toBe(null);
    expect(at("막차: 오후 11:52", "2026-12-21T22:30")).toEqual({ time: "23:52", left: 82 });
    expect(at("막차: 11:52", "2026-12-21T22:30")).toBe(null);
    expect(at("막차 놓치면 택시 3000엔\n막차: 23:52", "2026-12-21T23:30")?.left).toBe(22);
    expect(at("첫차 5:10 막차 23:52", "2026-12-21T23:30")?.time).toBe("23:52");
    expect(at("막차 23시 52분", "2026-12-21T23:30")?.time).toBe("23:52");
  });
});
