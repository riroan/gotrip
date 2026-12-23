// 네이티브 / 외부 클라이언트용 JWT 발급. 웹은 cookie 기반(loginAction)이라 별도.
// proxy.ts 가 Authorization: Bearer <token> 도 cookie 와 동등하게 검증함.
import { NextResponse } from "next/server";
import { z } from "zod";
import { signSession, SESSION_MAX_AGE_SEC } from "@/lib/auth";
import { authenticate } from "@/lib/authenticate";
import { readJsonLimited } from "@/lib/body";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
  code: z.string().max(20).optional(), // 2단계 인증을 켠 계정
});

export async function POST(req: Request) {
  const body = await readJsonLimited(req, 10_000);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "이메일과 비밀번호를 확인해줘." },
      { status: 400 },
    );
  }
  const { email, password, code } = parsed.data;

  // 웹 로그인과 같은 확인·같은 실패 제한 — 이 엔드포인트로 무차별 대입 우회 불가
  const auth = await authenticate(email, password, code);
  if (!auth.ok) {
    if (auth.reason === "limited") {
      return NextResponse.json(
        { error: "로그인 시도가 너무 많아. 잠시 뒤에 다시 해줘." },
        { status: 429, headers: { "Retry-After": String(Math.ceil(auth.retryAfterMs / 1000)) } },
      );
    }
    const error = { bad_password: "이메일 또는 비밀번호가 맞지 않아.", need_code: "code_required", bad_code: "invalid_code" }[auth.reason];
    return NextResponse.json({ error }, { status: 401 });
  }
  const { user } = auth;

  const token = await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion });
  return NextResponse.json({
    token,
    expiresInSec: SESSION_MAX_AGE_SEC,
    user: { id: user.id, email: user.email },
  });
}
