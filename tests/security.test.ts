import { describe, it } from "node:test";
import { expect } from "./expect";
import { readJsonLimited, readTextLimited } from "@/lib/body";
import { ipBucket, loginRateKey } from "@/lib/client-ip";
import { isPrivateKey } from "@/lib/clear-device-data";
import { newNonce, pageCsp } from "@/lib/csp";
import { isRealDate } from "@/lib/day-count";
import { trustedGateEmail } from "@/lib/gate";
import { rateLimitRefund, rateLimitTake } from "@/lib/rate-limit";
import { signSession, verifySession } from "@/lib/session";
import { base32Decode, consumeTotp, hotp, newTotpSecret } from "@/lib/totp";

describe("로그인 횟수 제한", () => {
  it("확인하기 전에 세서 동시에 보내도 limit 번까지만", async () => {
    const tries = await Promise.all(
      Array.from({ length: 50 }, async () => {
        if (rateLimitTake("race", 10, 60_000).limited) return 0;
        await new Promise((r) => setTimeout(r, 5)); // 비밀번호 확인하는 동안
        return 1;
      }),
    );
    expect(tries.filter(Boolean).length).toBe(10);
  });
  it("맞으면 한 번을 돌려받음 (0 밑으로는 안 감)", () => {
    for (let i = 0; i < 20; i++) {
      expect(rateLimitTake("ok", 3, 60_000).limited).toBe(false);
      rateLimitRefund("ok");
    }
    rateLimitRefund("ok");
    rateLimitRefund("none");
    expect([1, 2, 3, 4].map(() => rateLimitTake("ok", 3, 60_000).limited)).toEqual([false, false, false, true]);
  });
  it("IPv6 는 /64 로 묶음", () => {
    expect(loginRateKey("2001:db8:1:2::1")).toBe(loginRateKey("2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd"));
    expect(ipBucket("2001:db8:1:3::1") === ipBucket("2001:db8:1:2::1")).toBe(false);
    expect(["1.2.3.4", "::ffff:1.2.3.4", "::1", "fe80::1%eth0", "unknown"].map(ipBucket)).toEqual(["1.2.3.4", "1.2.3.4", "0:0:0:0::/64", "fe80:0:0:0::/64", "unknown"]);
  });
});

describe("입구 헤더", () => {
  it("서버에 적어 둔 이메일만 — 안 적었으면 누가 보내도 무시", () => {
    expect(trustedGateEmail("me@gmail.com", undefined)).toBe(null);
    expect(trustedGateEmail("me@gmail.com", " , ")).toBe(null);
    expect(trustedGateEmail("evil@x.com", "me@gmail.com")).toBe(null);
    expect(trustedGateEmail(null, "me@gmail.com")).toBe(null);
    expect(trustedGateEmail(" Me@Gmail.com ", "a@b.c, me@gmail.com")).toBe("me@gmail.com");
  });
});

describe("2단계 인증 코드", () => {
  it("한 번 쓴 코드는 다시 못 씀", () => {
    const secret = newTotpSecret();
    const now = 1_800_000_000_000;
    const code = (step: number) => hotp(base32Decode(secret), Math.floor(now / 30_000) + step);
    expect(consumeTotp(901, secret, code(0), now)).toBe(true);
    expect(consumeTotp(901, secret, code(0), now)).toBe(false);
    expect(consumeTotp(901, secret, code(-1), now)).toBe(false);
    expect(consumeTotp(902, secret, code(0), now)).toBe(true); // 다른 계정엔 영향 없음
    expect(consumeTotp(901, secret, code(1), now + 30_000)).toBe(true);
  });
});

describe("본문 크기 제한", () => {
  const stream = (parts: string[]) =>
    new Request("http://x/", {
      method: "POST",
      body: new ReadableStream({
        start(c) {
          for (const p of parts) c.enqueue(new TextEncoder().encode(p));
          c.close();
        },
      }),
      duplex: "half",
    } as RequestInit);
  it("길이를 안 알려 줘도 읽다가 넘으면 멈춤", async () => {
    expect(await readTextLimited(stream(["aaaa", "bbbb", "cccc"]), 10)).toBe(null);
    expect(await readTextLimited(stream(["가", "나"]), 6)).toBe("가나");
  });
  it("JSON 이 아니거나 비었으면 null", async () => {
    expect(await readJsonLimited(stream(['{"a"', ":1}"]))).toEqual({ a: 1 });
    expect(await readJsonLimited(stream(["{"]))).toBe(null);
    expect(await readJsonLimited(new Request("http://x/", { method: "POST" }))).toBe(null);
  });
});

describe("세션 키", () => {
  it("공개된 예시 값으로는 서명도 확인도 안 함", async () => {
    const old = process.env.AUTH_SECRET;
    try {
      process.env.AUTH_SECRET = "a-real-secret-0123456789abcdef";
      const t = await signSession({ sub: "1", email: "a@b.c" });
      expect((await verifySession(t))?.sub).toBe("1");
      process.env.AUTH_SECRET = "REPLACE_WITH_OPENSSL_RAND";
      let threw = false;
      await signSession({ sub: "1", email: "a@b.c" }).catch(() => (threw = true));
      expect(threw).toBe(true);
      expect(await verifySession(t)).toBe(null);
    } finally {
      if (old === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = old;
    }
  });
});

describe("로그아웃할 때 기기 정리", () => {
  it("서버에 원본이 있는 것만 지우고 기기에만 있는 것·설정은 남김", () => {
    expect(["gotrip:search-recent:2", "gotrip:booking-draft:2", "gotrip:memo-draft", "gotrip:created-items"].every(isPrivateKey)).toBe(true);
    expect(["gotrip:spots:2", "gotrip:notes-draft:2", "gotrip:theme", "gotrip:split:2"].some(isPrivateKey)).toBe(false);
  });
});

describe("그 밖", () => {
  it("없는 날짜는 거름", () => {
    expect(["2027-03-05", "2028-02-29", "2027-02-29", "2027-13-01", "0000-01-01"].map(isRealDate)).toEqual([true, true, false, false, false]);
  });
  it("CSP nonce 는 매번 다르고 인라인 스크립트는 안 풀어 줌", () => {
    const [a, b] = [newNonce(), newNonce()];
    expect(a === b).toBe(false);
    expect(pageCsp(a).includes(`'nonce-${a}'`)).toBe(true);
    expect(pageCsp(a).includes("unsafe-inline")).toBe(false);
  });
});
