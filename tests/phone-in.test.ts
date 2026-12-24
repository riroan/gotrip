import { describe, it } from "node:test";
import { expect } from "./expect";
import { phoneIn } from "@/app/(app)/trips/[id]/trip-notes";

describe("phoneIn", () => {
  it("값이 번호이거나 글 사이의 번호", () => {
    expect(phoneIn("집주인: 090-1234-5678")).toBe("090-1234-5678");
    expect(phoneIn("집주인 +81-90-1234-5678")).toBe("+81-90-1234-5678");
    expect(phoneIn("관리회사 06-6123-4567 평일만")).toBe("06-6123-4567");
  });
  it("비밀번호·날짜·주소는 번호가 아님", () => {
    for (const l of ["와이파이: gotrip-5G / 1234", "체크인 2026-12-05 15:00", "https://example.com/090-1234", "우편번호 556-0011", "예약 2026-1224-000123"]) expect(phoneIn(l)).toBe(null);
  });
});
