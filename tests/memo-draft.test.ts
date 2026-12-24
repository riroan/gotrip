import { test } from "node:test";
import { expect } from "./expect";
import { parseMemo } from "@/lib/memo-draft";

const at = Date.UTC(2026, 11, 24);
const raw = JSON.stringify({ at, id: 7, base: "휴무: 화", text: "휴무: 화\n창가 자리" });

test("적다 만 메모 — 같은 장소·메모가 그대로일 때만", () => {
  expect(parseMemo(raw, 7, "휴무: 화", at + 1000)).toBe("휴무: 화\n창가 자리");
  expect(parseMemo(raw, 8, "휴무: 화", at + 1000)).toBe(null);
  expect(parseMemo(raw, 7, "휴무: 수", at + 1000)).toBe(null);
  expect(parseMemo(raw, 7, "휴무: 화", at + 25 * 3600_000)).toBe(null);
  expect(parseMemo("{", 7, "", at)).toBe(null);
  expect(parseMemo(null, 7, "", at)).toBe(null);
});
