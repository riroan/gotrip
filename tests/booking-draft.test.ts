import { test } from "node:test";
import { expect } from "./expect";
import { parseDraft } from "@/lib/booking-draft";

const d = { kind: "stay", title: "난바 호텔", start: "2026-12-25T15:00", end: "", location: "", code: "AB12", notes: "" };
const at = Date.UTC(2026, 11, 24);
const raw = (v: unknown, t = at) => JSON.stringify({ at: t, d: v });

test("적다 만 예약 — 하루 안이면 그대로, 지났으면 버림", () => {
  expect(parseDraft(raw(d), at + 3600_000)).toEqual(d);
  expect(parseDraft(raw(d), at + 25 * 3600_000)).toBe(null);
});

test("적다 만 예약 — 없거나 깨졌거나 빈 것", () => {
  expect(parseDraft(null, at)).toBe(null);
  expect(parseDraft("{", at)).toBe(null);
  expect(parseDraft(raw({ ...d, kind: "boat" }), at)).toBe(null);
  expect(parseDraft(raw({ ...d, start: 3 }), at)).toBe(null);
  expect(parseDraft(raw({ ...d, title: " ", code: "" }), at)).toBe(null);
});
