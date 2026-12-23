"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, signSession, verifyPassword } from "@/lib/auth";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { setSessionCookie } from "@/lib/session-cookie";
import { rateLimitRefund, rateLimitTake } from "@/lib/rate-limit";
import { consumeTotp, newTotpSecret, otpauthUrl } from "@/lib/totp";

export type PasswordState = { error: string | null; ok?: boolean };

const schema = z.object({
  current: z.string().min(1, "지금 비밀번호를 입력해줘").max(200),
  next: z.string().min(8, "새 비밀번호는 8자 이상").max(200),
  confirm: z.string().max(200),
});

// 지금 비밀번호 대입 방어 — 계정당 10분에 실패 5회
const FAIL_LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

const tooMany = (ms: number) => `시도가 너무 많아. ${Math.max(1, Math.ceil(ms / 60_000))}분 뒤에 다시 해줘.`;

// 지금 비밀번호 확인 — 맞으면 null, 아니면 보여 줄 문구. 확인 전에 먼저 셈 (동시 요청으로 제한 우회 방지)
async function checkPassword(userId: number, password: string): Promise<string | null> {
  const rlKey = `password:${userId}`;
  const rl = rateLimitTake(rlKey, FAIL_LIMIT, WINDOW_MS);
  if (rl.limited) return tooMany(rl.retryAfterMs);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  if (!user || !(await verifyPassword(password, user.password))) return "지금 비밀번호가 맞지 않아";
  rateLimitRefund(rlKey);
  return null;
}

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

  // bcrypt 는 72바이트까지만 봄 — 뒤가 조용히 잘리지 않게 (한글은 한 글자 3바이트)
  if (Buffer.byteLength(next, "utf8") > 72) return { error: "새 비밀번호가 너무 길어 (한글 24자, 영문 72자까지)" };

  const wrong = await checkPassword(userId, current);
  if (wrong) return { error: wrong };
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
const ALREADY_ON = "이미 켜져 있어. 바꾸려면 먼저 지금 코드로 꺼줘.";

// 켜기 1단계: 비밀번호를 확인하고 임시 비밀키를 만들어 돌려줌 (인증 앱에 등록). 첫 코드를 확인해야 실제로 켜짐.
// 비밀번호를 묻는 이유: 세션만 훔친 사람이 자기 인증 앱을 걸어 주인을 못 들어오게 하는 걸 막음.
export async function startTotpSetupAction(password: string): Promise<{ error: string } | { error: null; secret: string; url: string }> {
  const userId = await requireUserIdOrLogin();
  if (typeof password !== "string" || !password || password.length > 200) return { error: "지금 비밀번호를 입력해줘" };
  const wrong = await checkPassword(userId, password);
  if (wrong) return { error: wrong };
  const secret = newTotpSecret();
  // 이미 켜져 있으면 못 바꿈 — 끄기(지금 코드 필요)를 거치지 않고 새 키로 덮어쓰지 못하게
  const res = await prisma.user.updateMany({ where: { id: userId, totpSecret: null }, data: { totpPendingSecret: secret } });
  if (res.count === 0) return { error: ALREADY_ON };
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
  return { error: null, secret, url: otpauthUrl(secret, user.email) };
}

// 켜기 2단계: 인증 앱의 코드가 맞으면 켬. 다른 기기의 로그인은 끊음 (2단계 인증 없이 들어와 있던 세션 정리).
export async function confirmTotpAction(code: string): Promise<{ error: string | null }> {
  const userId = await requireUserIdOrLogin();
  if (typeof code !== "string") return { error: "코드를 넣어줘" };
  const rlKey = `totp:${userId}`;
  const rl = rateLimitTake(rlKey, FAIL_LIMIT, WINDOW_MS);
  if (rl.limited) return { error: tooMany(rl.retryAfterMs) };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpSecret: true, totpPendingSecret: true } });
  if (user?.totpSecret) return { error: ALREADY_ON };
  if (!user?.totpPendingSecret) return { error: "처음부터 다시 켜줘" };
  if (!consumeTotp(userId, user.totpPendingSecret, code)) return { error: "코드가 맞지 않아. 인증 앱의 지금 코드를 넣어줘." };
  rateLimitRefund(rlKey);
  const res = await prisma.user.updateMany({
    where: { id: userId, totpSecret: null, totpPendingSecret: user.totpPendingSecret },
    data: { totpSecret: user.totpPendingSecret, totpPendingSecret: null },
  });
  if (res.count === 0) return { error: "처음부터 다시 켜줘" };
  await bumpSessionAndReissue(userId);
  return { error: null };
}

// 끄기: 지금 코드가 맞아야 (세션만 훔친 사람이 끄지 못하게).
export async function disableTotpAction(code: string): Promise<{ error: string | null }> {
  const userId = await requireUserIdOrLogin();
  if (typeof code !== "string") return { error: "코드를 넣어줘" };
  const rlKey = `totp:${userId}`;
  const rl = rateLimitTake(rlKey, FAIL_LIMIT, WINDOW_MS);
  if (rl.limited) return { error: tooMany(rl.retryAfterMs) };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpSecret: true } });
  if (user?.totpSecret && !consumeTotp(userId, user.totpSecret, code)) return { error: "코드가 맞지 않아. 방금 쓴 코드라면 새 코드가 뜬 뒤에 넣어줘." };
  rateLimitRefund(rlKey);
  if (user?.totpSecret) await prisma.user.update({ where: { id: userId }, data: { totpSecret: null, totpPendingSecret: null } });
  return { error: null };
}
