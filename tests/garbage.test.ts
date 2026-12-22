import { describe, it } from "node:test";
import { expect } from "./expect";
import { findGarbage, garbageHits, GARBAGE_ITEMS, lastPickups, nextPickup } from "@/lib/garbage";
import { parseGarbage } from "@/lib/weekday-notes";

describe("findGarbage", () => {
  it("이름 먼저, 다른 이름으로도", () => {
    expect(findGarbage("페트병")[0].name).toBe("페트병");
    expect(findGarbage("맥주캔").map((x) => x.name)).toEqual(["캔"]);
    expect(findGarbage("보조 배터리")[0].kind).toBe("box");
    expect(findGarbage("우주선")).toEqual([]);
    expect(findGarbage("").length).toBe(GARBAGE_ITEMS.length);
  });
});

describe("garbageHits", () => {
  it("한 글자는 이름이 딱 그것일 때만", () => {
    expect(garbageHits("약").map((x) => x.name)).toEqual(["약"]);
    expect(garbageHits("칼").length).toBe(1);
    expect(garbageHits("물")).toEqual([]);
    expect(garbageHits(" ")).toEqual([]);
    expect(garbageHits("상자").length).toBe(2);
  });
});

describe("nextPickup", () => {
  const rules = parseGarbage("쓰레기 — 타는 쓰레기: 월·목\n쓰레기 — 안 타는 쓰레기: 첫째·셋째 금\n쓰레기 — 캔·병·페트: 수");
  it("메모의 요일에서 다음 날 — '안 타는' 을 타는 쓰레기로 읽지 않음", () => {
    // 2026-12-23 수
    expect(nextPickup(rules, "can", "2026-12-23")).toBe("2026-12-23");
    expect(nextPickup(rules, "burn", "2026-12-25")).toBe("2026-12-28");
    // 첫째 금요일이 설날(1/1) — 연말연시엔 안 걷으니 셋째 금요일
    expect(nextPickup(rules, "nonburn", "2026-12-23")).toBe("2027-01-15");
  });
  it("메모에 없는 종류·대형은 null", () => {
    expect(nextPickup(rules, "plastic", "2026-12-23")).toBe(null);
    expect(nextPickup(rules, "large", "2026-12-23")).toBe(null);
    expect(nextPickup([], "burn", "2026-12-23")).toBe(null);
  });
});

describe("lastPickups", () => {
  it("떠나기 전 마지막 수거인지 — 연말연시는 안 걷는 걸로", () => {
    const rules = parseGarbage("쓰레기 — 타는 쓰레기: 월·목\n쓰레기 — 캔·병·페트: 월");
    // 12/28 월 → 1/3 일 출국: 12/31 목은 쉬니 타는 쓰레기도 마지막
    expect(lastPickups(rules, "2026-12-28", "2027-01-03")).toEqual(["타는 쓰레기", "캔·병·페트"]);
    expect(lastPickups(rules, "2026-12-21", "2026-12-25")).toEqual(["캔·병·페트"]);
    expect(lastPickups(rules, "2026-12-21", "2026-12-28")).toEqual([]);
  });
});
