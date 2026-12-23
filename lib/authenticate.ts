// 이메일·비밀번호(+2단계 코드) 확인 — 웹 로그인(loginAction)과 토큰 발급(/api/auth/token)이 같이 씀.
// 한쪽만 고쳐서 다른 쪽이 우회로가 되지 않게 한곳에 둠.
import { getDummyPasswordHash, verifyPassword } from "@/lib/auth";
import { clientIp, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS, loginRateKey } from "@/lib/client-ip";
import { prisma } from "@/lib/db";
import { rateLimitRefund, rateLimitTake } from "@/lib/rate-limit";
import { consumeTotp } from "@/lib/totp";

export type AuthResult =
  | { ok: true; user: { id: number; email: string; sessionVersion: number } }
  | { ok: false; reason: "limited"; retryAfterMs: number }
  | { ok: false; reason: "bad_password" | "need_code" | "bad_code" };

export async function authenticate(email: string, password: string, code?: string): Promise<AuthResult> {
  // 확인하기 전에 먼저 한 번으로 셈 (동시에 여러 개를 보내 제한을 지나가지 못하게). 맞으면 돌려줌
  const key = loginRateKey(await clientIp());
  const rl = rateLimitTake(key, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS);
  if (rl.limited) return { ok: false, reason: "limited", retryAfterMs: rl.retryAfterMs };

  const user = await prisma.user.findUnique({ where: { email } });
  // 타이밍 공격 완화: user 가 없어도 더미 해시로 bcrypt 를 실행해 응답 시간을 비슷하게 유지
  // (없으면 즉시 응답 → 응답 속도로 이메일 존재 여부가 드러남).
  const ok = await verifyPassword(password, user?.password ?? (await getDummyPasswordHash()));
  if (!user || !ok) return { ok: false, reason: "bad_password" };

  if (user.totpSecret) {
    if (!code) {
      rateLimitRefund(key);
      return { ok: false, reason: "need_code" };
    }
    // 코드는 6자리뿐이라 IP 를 바꿔 가며 찍는 것도 막게 계정별로도 셈. 비밀번호가 맞아야 여기까지 와서
    // 모르는 사람이 주인을 잠글 수는 없음. (설정의 켜기·끄기와 같은 칸)
    const codeKey = `totp:${user.id}`;
    const codeRl = rateLimitTake(codeKey, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS);
    if (codeRl.limited) return { ok: false, reason: "limited", retryAfterMs: codeRl.retryAfterMs };
    if (!consumeTotp(user.id, user.totpSecret, code)) return { ok: false, reason: "bad_code" };
    rateLimitRefund(codeKey);
  }
  rateLimitRefund(key);
  return { ok: true, user: { id: user.id, email: user.email, sessionVersion: user.sessionVersion } };
}
