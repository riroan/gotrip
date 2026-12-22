import { describe, it } from "node:test";
import { expect } from "./expect";
import { agoLabel, nightsSince, parseSpots, putSpot, type Spot } from "@/lib/spots";

const s = (kind: Spot["kind"], at = "2026-12-22T05:00:00Z"): Spot => ({ kind, lat: 34.6, lng: 135.5, accuracy: 10, at, memo: "" });

describe("spots", () => {
  it("종류마다 하나만, 깨진 값은 버림", () => {
    const list = putSpot(putSpot([], s("bike")), s("locker"));
    const again = putSpot(list, { ...s("bike"), lat: 35 });
    expect(again).toHaveLength(2);
    expect(again.find((x) => x.kind === "bike")!.lat).toBe(35);
    expect(parseSpots(JSON.stringify([...again, { kind: "x" }, null]))).toHaveLength(2);
    expect(parseSpots("{")).toEqual([]);
    expect(parseSpots("__ssr__")).toEqual([]);
  });
  it("지난 시간", () => {
    const at = "2026-12-22T05:00:00Z";
    expect(agoLabel(at, new Date("2026-12-22T05:00:20Z"))).toBe("방금");
    expect(agoLabel(at, new Date("2026-12-22T05:42:00Z"))).toBe("42분 전");
    expect(agoLabel(at, new Date("2026-12-22T08:10:00Z"))).toBe("3시간 전");
    expect(agoLabel(at, new Date("2026-12-24T08:10:00Z"))).toBe("2일 전");
  });
  it("여행지 자정 기준", () => {
    // 도쿄 14:00 에 맡김 → 23:59 는 당일, 00:01 은 하루 지남
    expect(nightsSince("2026-12-22T05:00:00Z", new Date("2026-12-22T14:59:00Z"), "Asia/Tokyo")).toBe(0);
    expect(nightsSince("2026-12-22T05:00:00Z", new Date("2026-12-22T15:01:00Z"), "Asia/Tokyo")).toBe(1);
  });
});
