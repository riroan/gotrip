"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  signSession,
  verifyPassword,
  getDummyPasswordHash,
} from "@/lib/auth";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";
import { setSessionCookie } from "@/lib/session-cookie";
import { verifyTotp } from "@/lib/totp";
import { clientIp, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS, loginRateKey } from "@/lib/client-ip";

// needCode: 비밀번호는 맞았고 2단계 인증 코드가 필요 → 폼이 코드 칸을 보여줌
export type LoginState = { error: string | null; needCode?: boolean };

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
  code: z.string().max(20).optional(),
});

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
    code: formData.get("code") || undefined,
  });
  if (!parsed.success) {
    return { error: "이메일과 비밀번호를 확인해줘." };
  }

  const { email, password, next, code } = parsed.data;

  const rlKey = loginRateKey(await clientIp());
  const rl = rateLimitStatus(rlKey, LOGIN_FAIL_LIMIT);
  if (rl.limited) {
    const minutes = Math.max(1, Math.ceil(rl.retryAfterMs / 60_000));
    return { error: `로그인 시도가 너무 많아. ${minutes}분 뒤에 다시 해줘.` };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  // 타이밍 공격 완화: user 가 없어도 더미 해시로 bcrypt 를 실행해 응답 시간을 비슷하게 유지
  // (없으면 즉시 응답 → 응답 속도로 이메일 존재 여부가 드러남).
  const ok = await verifyPassword(password, user?.password ?? (await getDummyPasswordHash()));
  if (!user || !ok) {
    rateLimitHit(rlKey, LOGIN_WINDOW_MS);
    return { error: "이메일 또는 비밀번호가 맞지 않아." };
  }
  // 2단계 인증: 코드가 없으면 코드 칸을 띄우고, 틀리면 실패로 셈 (같은 IP 제한 버킷)
  if (user.totpSecret) {
    if (!code) return { error: null, needCode: true };
    if (!verifyTotp(user.totpSecret, code)) {
      rateLimitHit(rlKey, LOGIN_WINDOW_MS);
      return { error: "인증 코드가 맞지 않아. 인증 앱의 지금 코드를 넣어줘.", needCode: true };
    }
  }
  rateLimitReset(rlKey);

  const token = await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion });
  await setSessionCookie(token);


  // next 경로 open-redirect 방지: 내부 경로 (/ 로 시작, //로 시작 안 함)만 허용
  const target = isSafeInternalPath(next) ? next! : "/";
  redirect(target);
}

// 브라우저는 "/\evil.com" 의 백슬래시를 슬래시로 바꿔 "//evil.com"(프로토콜 상대 URL)로 해석 →
// 백슬래시·제어문자를 거부하고, 마지막으로 실제 URL 파싱 결과의 origin 이 바뀌지 않는지 확인.
function isSafeInternalPath(p: string | undefined): boolean {
  if (!p) return false;
  if (!p.startsWith("/")) return false;
  if (p.startsWith("//")) return false;
  if (p.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(p)) return false;
  try {
    const base = "http://gotrip.internal";
    return new URL(p, base).origin === base;
  } catch {
    return false;
  }
}
