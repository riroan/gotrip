"use server";

import { cookies, headers } from "next/headers";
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

export type LoginState = { error: string | null };

// 무차별 대입 방어: IP 당 10분에 실패 10회까지.
// 계정(이메일) 단위로는 걸지 않음 — 공격자가 주인 계정을 일부러 잠가버리는 걸 막기 위해.
const LOGIN_FAIL_LIMIT = 10;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

// 클라이언트 IP. Ingress(Traefik)가 x-real-ip 를 세팅하고 x-forwarded-for 끝에 실제 접속 IP 를
// 붙임 → 클라이언트가 위조할 수 있는 왼쪽 값 대신 가장 오른쪽 값을 사용.
async function clientIp(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = h.get("x-forwarded-for");
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last || "unknown";
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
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

  const rlKey = `login:${await clientIp()}`;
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
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(p)) return false;
  try {
    const base = "http://gotrip.internal";
    return new URL(p, base).origin === base;
  } catch {
    return false;
  }
}
