import { describe, it } from "node:test";
import { expect } from "./expect";
import { dryDay, tempChange, type DayWeather } from "@/lib/weather";

const w = (label: string, max = 10, min = 2): DayWeather => ({ emoji: "", label, max, min });

describe("날씨 힌트", () => {
  it("옷을 바꿔 입을 만큼 달라질 때만", () => {
    expect(tempChange(w("맑음", 14, 6), w("맑음", 8, 1))).toBe(-5);
    expect(tempChange(w("맑음", 8, 1), w("맑음", 14, 6))).toBe(6);
    expect(tempChange(w("맑음", 10, 2), w("맑음", 12, 3))).toBe(null);
    expect(tempChange(undefined, w("맑음"))).toBe(null);
  });
  it("맑은 날 먼저, 없으면 비 안 오는 날", () => {
    const d = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
    expect(dryDay({ [d[0]]: w("흐림"), [d[1]]: w("맑음") }, d)).toBe(d[1]);
    expect(dryDay({ [d[0]]: w("비"), [d[1]]: w("흐림") }, d)).toBe(d[1]);
    expect(dryDay({ [d[0]]: w("비"), [d[3]]: w("맑음") }, d)).toBe(null);
  });
});
