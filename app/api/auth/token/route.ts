// 네이티브 / 외부 클라이언트용 JWT 발급. 웹은 cookie 기반(loginAction)이라 별도.
// proxy.ts 가 Authorization: Bearer <token> 도 cookie 와 동등하게 검증함.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { signSession, verifyPassword, getDummyPasswordHash, SESSION_MAX_AGE_SEC } from "@/lib/auth";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";
import { verifyTotp } from "@/lib/totp";
import { clientIp, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS, loginRateKey } from "@/lib/client-ip";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
  code: z.string().max(20).optional(), // 2단계 인증을 켠 계정
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "이메일과 비밀번호를 확인해줘." },
      { status: 400 },
    );
  }
  const { email, password, code } = parsed.data;

  // 웹 로그인과 같은 실패 제한 버킷 — 이 엔드포인트로 무차별 대입 우회 불가
  const rlKey = loginRateKey(await clientIp());
  const rl = rateLimitStatus(rlKey, LOGIN_FAIL_LIMIT);
  if (rl.limited) {
    return NextResponse.json(
      { error: "로그인 시도가 너무 많아. 잠시 뒤에 다시 해줘." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  // 타이밍 공격 완화: user 가 없어도 더미 해시로 bcrypt 실행 → 응답 시간으로 이메일 존재 여부가 안 드러남.
  const ok = await verifyPassword(password, user?.password ?? (await getDummyPasswordHash()));
  if (!user || !ok) {
    rateLimitHit(rlKey, LOGIN_WINDOW_MS);
    return NextResponse.json(
      { error: "이메일 또는 비밀번호가 맞지 않아." },
      { status: 401 },
    );
  }
  if (user.totpSecret) {
    if (!code) return NextResponse.json({ error: "code_required" }, { status: 401 });
    if (!verifyTotp(user.totpSecret, code)) {
      rateLimitHit(rlKey, LOGIN_WINDOW_MS);
      return NextResponse.json({ error: "invalid_code" }, { status: 401 });
    }
  }
  rateLimitReset(rlKey);

  const token = await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion });
  return NextResponse.json({
    token,
    expiresInSec: SESSION_MAX_AGE_SEC,
    user: { id: user.id, email: user.email },
  });
}
