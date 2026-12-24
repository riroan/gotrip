import { test } from "node:test";
import { expect } from "./expect";
import { idleLoad } from "@/lib/idle-load";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("미리 받기 — 하나씩 차례로, 같은 조각은 한 번만, 실패한 건 다음에 다시", async () => {
  (globalThis as { window?: unknown }).window = { setTimeout: (f: () => void) => setTimeout(f, 1) };
  let now = 0;
  let most = 0;
  const calls: string[] = [];
  let offline = true;
  const make = (name: string, fails = false) => async () => {
    calls.push(name);
    most = Math.max(most, ++now);
    await wait(3);
    now--;
    if (fails && offline) throw new Error("끊김");
  };
  const a = make("a");
  const b = make("b", true);
  const c = make("c");
  idleLoad(a, b);
  idleLoad(a, c);
  await wait(80);
  expect(calls).toEqual(["a", "b", "c"]);
  expect(most).toBe(1);
  offline = false;
  idleLoad(a, b);
  await wait(40);
  expect(calls).toEqual(["a", "b", "c", "b"]);
});
