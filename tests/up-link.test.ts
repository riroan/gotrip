import { test } from "node:test";
import { expect } from "./expect";
import { stepsBack } from "@/lib/steps-back";

test("‹ 는 온 길로 돌아감 — 편집을 저장하고 와도 홈까지 한 번에", () => {
  expect(stepsBack(["/", "/trips/2"], 1, "/")).toBe(1);
  // 홈 → 여행 → (편집 저장 뒤) 여행
  expect(stepsBack(["/", "/trips/2", "/trips/2"], 2, "/")).toBe(2);
  expect(stepsBack(["/", "/trips/2", "/trips/2/edit", "/trips/2"], 3, "/")).toBe(3);
  // 편집 → 여행
  expect(stepsBack(["/", "/trips/2", "/trips/2/edit"], 2, "/trips/2")).toBe(1);
});

test("온 길에 없거나 다른 화면을 거쳤으면 0 — 그 주소로 바로 감", () => {
  expect(stepsBack(["/trips/2"], 0, "/")).toBe(0);
  expect(stepsBack([null, "/trips/2"], 1, "/")).toBe(0);
  expect(stepsBack(["/", "/stats", "/trips/2"], 2, "/")).toBe(0);
  expect(stepsBack(["/", "/trips/22", "/trips/2"], 2, "/")).toBe(0);
});
