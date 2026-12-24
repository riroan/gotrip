import { describe, it } from "node:test";
import { expect } from "./expect";
import { listNames } from "@/lib/list-names";

describe("listNames", () => {
  it("shortens long lists", () => {
    expect(listNames(["우유"], 3)).toBe("우유");
    expect(listNames(["우유", "계란", "치약"], 3)).toBe("우유, 계란, 치약");
    expect(listNames(["우유", "계란", "치약", "빵", "김"], 3)).toBe("우유, 계란, 치약 외 2개");
  });
});
