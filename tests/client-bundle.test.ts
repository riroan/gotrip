import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { it } from "node:test";
import { expect } from "./expect";

// zod(압축해도 30KB)가 화면 번들에 딸려 들어오지 않게 — "use client" 파일에서 import 를 따라가 봄.
// 서버 액션("use server")은 화면에 안 실리니 거기서 멈춤.
const root = resolve(__dirname, "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
const directive = (src: string, d: string) => new RegExp(`^(?:\\s|//.*\\n|/\\*[\\s\\S]*?\\*/)*["']${d}["']`).test(src);
const find = (from: string, spec: string) => {
  const base = spec.startsWith("@/") ? join(root, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  return base && [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => existsSync(p));
};

it("화면 코드가 zod 를 끌어오지 않음", () => {
  const from = new Map<string, string | null>();
  const queue = ["app", "components", "lib"].flatMap((d) => walk(join(root, d))).filter((p) => directive(readFileSync(p, "utf8"), "use client"));
  expect(queue.length > 20).toBe(true);
  for (const p of queue) from.set(p, null);
  const bad: string[] = [];
  while (queue.length) {
    const p = queue.pop()!;
    const src = readFileSync(p, "utf8");
    if (directive(src, "use server")) continue;
    for (const m of src.matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?)\s*from\s+["']([^"']+)["']/gm)) {
      // { type A, type B } 만 가져오면 번들에 안 남음
      if (/^\{/.test(m[1]) && m[1].replace(/[{}\s]/g, "") && m[1].replace(/[{}]/g, "").split(",").every((x) => !x.trim() || x.trim().startsWith("type "))) continue;
      if (m[2] === "zod") {
        let trail = "";
        for (let q: string | null = p; q; q = from.get(q) ?? null) trail += `${trail && " ← "}${q.slice(root.length + 1)}`;
        bad.push(trail);
      }
      const next = find(p, m[2]);
      if (next && !from.has(next)) {
        from.set(next, p);
        queue.push(next);
      }
    }
  }
  expect(bad).toEqual([]);
});
