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
  it("낮·빈 칸·메모 없음은 null", () => {
    expect(at("막차: 23:52", "2026-12-22T14:00")).toBe(null);
    expect(at("막차: \n영사콜센터: 02", "2026-12-22T23:00")).toBe(null);
    expect(at(null, "2026-12-22T23:00")).toBe(null);
  });
});
