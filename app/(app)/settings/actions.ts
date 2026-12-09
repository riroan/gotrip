"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, signSession, verifyPassword } from "@/lib/auth";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { setSessionCookie } from "@/lib/session-cookie";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";

export type PasswordState = { error: string | null; ok?: boolean };

const schema = z.object({
  current: z.string().min(1, "지금 비밀번호를 입력해줘").max(200),
  next: z.string().min(8, "새 비밀번호는 8자 이상").max(200),
  confirm: z.string().max(200),
});

// 지금 비밀번호 대입 방어 — 계정당 10분에 실패 5회
const FAIL_LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

// 세션 버전을 올려 다른 기기의 로그인을 끊고, 이 기기는 새 토큰으로 계속 로그인 상태 유지.
async function bumpSessionAndReissue(userId: number, data: { password?: string } = {}) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { ...data, sessionVersion: { increment: 1 } },
    select: { id: true, email: true, sessionVersion: true },
  });
  await setSessionCookie(
    await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion }),
  );
}

export async function changePasswordAction(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const userId = await requireUserIdOrLogin();
  const parsed = schema.safeParse({
    current: formData.get("current"),
    next: formData.get("next"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "입력을 확인해줘" };
  const { current, next, confirm } = parsed.data;
  if (next !== confirm) return { error: "새 비밀번호 확인이 달라" };
  if (next === current) return { error: "지금 비밀번호와 다르게 정해줘" };

  const rlKey = `password:${userId}`;
  const rl = rateLimitStatus(rlKey, FAIL_LIMIT);
  if (rl.limited) {
    return { error: `시도가 너무 많아. ${Math.max(1, Math.ceil(rl.retryAfterMs / 60_000))}분 뒤에 다시 해줘.` };
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  if (!user || !(await verifyPassword(current, user.password))) {
    rateLimitHit(rlKey, WINDOW_MS);
    return { error: "지금 비밀번호가 맞지 않아" };
  }
  rateLimitReset(rlKey);
  await bumpSessionAndReissue(userId, { password: await hashPassword(next) });
  return { error: null, ok: true };
}

// 폰을 잃어버렸을 때 등 — 이 기기만 남기고 모든 로그인 끊기.
export async function logoutOtherDevicesAction(): Promise<{ ok: true }> {
  const userId = await requireUserIdOrLogin();
  await bumpSessionAndReissue(userId);
  return { ok: true };
}
