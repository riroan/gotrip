import { describe, it } from "node:test";
import { expect } from "./expect";
import { fillSlot, missingSlots } from "@/app/(app)/trips/[id]/trip-notes";

const N = "와이파이: \n쓰레기 — 캔·병·페트: \n빨래방: 역 앞";

describe("fillSlot", () => {
  it("그 줄만 채움", () => {
    expect(fillSlot(N, "쓰레기 — 캔·병·페트:", " 수 ")).toBe("와이파이: \n쓰레기 — 캔·병·페트: 수\n빨래방: 역 앞");
    expect(fillSlot(N, "와이파이:", "a / b\nc")).toBe("와이파이: a / b c\n쓰레기 — 캔·병·페트: \n빨래방: 역 앞");
  });
  it("이미 채워졌거나 없는 줄·빈 값은 그대로 둠", () => {
    expect(fillSlot(N, "빨래방:", "x")).toBe(null);
    expect(fillSlot(N, "병원:", "x")).toBe(null);
    expect(fillSlot(N, "와이파이:", "  ")).toBe(null);
  });
});

describe("missingSlots", () => {
  it("이름으로 견줘 빠진 빈 칸만", () => {
    expect(missingSlots("와이파이: abc\n막차 : 23:50", "와이파이: \n막차: \n빨래방: \n영사콜센터: +82")).toEqual(["빨래방: "]);
  });
});
