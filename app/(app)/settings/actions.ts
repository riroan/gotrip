"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, signSession, verifyPassword } from "@/lib/auth";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { setSessionCookie } from "@/lib/session-cookie";
import { rateLimitHit, rateLimitReset, rateLimitStatus } from "@/lib/rate-limit";
import { newTotpSecret, otpauthUrl, verifyTotp } from "@/lib/totp";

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

// ---- 2단계 인증 (TOTP) ----

// 켜기 1단계: 임시 비밀키를 만들어 돌려줌 (인증 앱에 등록). 첫 코드를 확인해야 실제로 켜짐.
export async function startTotpSetupAction(): Promise<{ secret: string; url: string }> {
  const userId = await requireUserIdOrLogin();
  const secret = newTotpSecret();
  const user = await prisma.user.update({
    where: { id: userId },
    data: { totpPendingSecret: secret },
    select: { email: true },
  });
  return { secret, url: otpauthUrl(secret, user.email) };
}

// 켜기 2단계: 인증 앱의 코드가 맞으면 켬. 코드 대입은 계정당 제한(비밀번호 변경과 같은 버킷).
export async function confirmTotpAction(code: string): Promise<{ error: string | null }> {
  const userId = await requireUserIdOrLogin();
  const rlKey = `password:${userId}`;
  if (rateLimitStatus(rlKey, FAIL_LIMIT).limited) return { error: "시도가 너무 많아. 잠시 뒤에 다시 해줘." };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpPendingSecret: true } });
  if (!user?.totpPendingSecret) return { error: "처음부터 다시 켜줘" };
  if (!verifyTotp(user.totpPendingSecret, code)) {
    rateLimitHit(rlKey, WINDOW_MS);
    return { error: "코드가 맞지 않아. 인증 앱의 지금 코드를 넣어줘." };
  }
  rateLimitReset(rlKey);
  await prisma.user.update({
    where: { id: userId },
    data: { totpSecret: user.totpPendingSecret, totpPendingSecret: null },
  });
  return { error: null };
}

// 끄기: 지금 코드가 맞아야 (세션만 훔친 사람이 끄지 못하게).
export async function disableTotpAction(code: string): Promise<{ error: string | null }> {
  const userId = await requireUserIdOrLogin();
  const rlKey = `password:${userId}`;
  if (rateLimitStatus(rlKey, FAIL_LIMIT).limited) return { error: "시도가 너무 많아. 잠시 뒤에 다시 해줘." };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpSecret: true } });
  if (!user?.totpSecret) return { error: null };
  if (!verifyTotp(user.totpSecret, code)) {
    rateLimitHit(rlKey, WINDOW_MS);
    return { error: "코드가 맞지 않아" };
  }
  rateLimitReset(rlKey);
  await prisma.user.update({ where: { id: userId }, data: { totpSecret: null, totpPendingSecret: null } });
  return { error: null };
}
