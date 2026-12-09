"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  signSession,
  verifyPassword,
  getDummyPasswordHash,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
} from "@/lib/auth";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";
import { clientIp, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS, loginRateKey } from "@/lib/client-ip";

export type LoginState = { error: string | null };

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
  });
  if (!parsed.success) {
    return { error: "이메일과 비밀번호를 확인해줘." };
  }

  const { email, password, next } = parsed.data;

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
  rateLimitReset(rlKey);

  const token = await signSession({ sub: String(user.id), email: user.email });
  const cookieStore = await cookies();
  cookieStore.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });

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
