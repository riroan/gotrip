import { describe, it } from "node:test";
import { expect } from "./expect";
import { isMissingChunk } from "@/lib/stale-app";
describe("배포 뒤 옛 앱", () => {
  it("조각을 못 받은 오류만 가림", () => {
    const e = (message: string, name = "Error") => ({ name, message });
    for (const x of [e("", "ChunkLoadError"), e("Failed to load chunk /_next/static/chunks/a.js from module 1"), e("Importing a module script failed."), e("Failed to fetch dynamically imported module: x")]) expect(isMissingChunk(x)).toBe(true);
    expect(isMissingChunk(e("undefined is not an object"))).toBe(false);
  });
});
