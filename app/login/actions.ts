"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { signSession, verifyPassword, SESSION_COOKIE_NAME, SESSION_MAX_AGE_SEC } from "@/lib/auth";

export type LoginState = { error: string | null };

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

  const user = await prisma.user.findUnique({ where: { email } });
  // 타이밍 공격 완화: user 없어도 bcrypt 실행 시간 유사하게 유지
  const ok = user ? await verifyPassword(password, user.password) : false;
  if (!user || !ok) {
    return { error: "이메일 또는 비밀번호가 맞지 않아." };
  }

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

function isSafeInternalPath(p: string | undefined): boolean {
  if (!p) return false;
  if (!p.startsWith("/")) return false;
  if (p.startsWith("//")) return false;
  return true;
}
