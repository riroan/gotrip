import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect";
import { readXlsx, isEncrypted, XlsxError } from "@/lib/xlsx";

// 픽스처: 트래블월렛 이용내역과 같은 모양의 가짜 데이터 (비밀번호도 테스트용)
const file = (n: string) => new Uint8Array(readFileSync(`${__dirname}/fixtures/${n}`));
const PW = "gotrip-test";

describe("readXlsx", () => {
  it("reads a plain xlsx", async () => {
    const rows = await readXlsx(file("travelwallet-sample-plain.xlsx"));
    expect(rows[12][1]).toBe("날짜(Date)");
    expect(rows[15][9]).toBe("ICHIRAN TEST");
    expect(rows[15][7]).toBe("- 1,380");
  });
  it("decrypts a password-protected xlsx in place", async () => {
    const f = file("travelwallet-sample.xlsx");
    expect(isEncrypted(f)).toBe(true);
    const rows = await readXlsx(f, PW);
    expect(rows[15][9]).toBe("ICHIRAN TEST");
    expect(rows[15][1]).toBe("2027.03.21");
  });
  it("says so when the password is wrong", async () => {
    let code = "";
    try {
      await readXlsx(file("travelwallet-sample.xlsx"), "wrong");
    } catch (e) {
      code = (e as XlsxError).code;
    }
    expect(code).toBe("password");
  });
});
