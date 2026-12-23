// Google 로그인 입구(oauth2-proxy, Traefik forwardAuth) 뒤에서 도는 자동 로그인.
// 입구를 통과한 요청에는 Traefik 이 X-Auth-Request-Email 을 덮어써서 넣는다 (클라이언트가 보낸 값은 버려짐).

export const GATE_EMAIL_HEADER = "x-auth-request-email";

/**
 * 이 헤더는 누구나 붙여 보낼 수 있다 — 입구가 덮어써 주는 서버에서만 믿을 수 있음. 그래서 AUTH_GATE_EMAILS
 * (들여보낼 Google 이메일, 쉼표로 여럿)를 적어 둔 서버에서만 켜지고, 거기 없는 이메일은 거절한다.
 * 안 적으면 헤더를 무시하고 비밀번호 로그인만 (헤더 하나로 비밀번호·2단계 인증을 건너뛰지 못하게).
 */
export function trustedGateEmail(header: string | null, allowed = process.env.AUTH_GATE_EMAILS): string | null {
  const email = header?.trim().toLowerCase();
  if (!email) return null;
  const list = (allowed ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return list.includes(email) ? email : null;
}

// 입구가 알려준 이메일로 gotrip 계정을 고른다. 같은 이메일이 없으면, 계정이 하나뿐일 때 그 계정
// (입구는 허용한 Google 계정만 들여보내므로 혼자 쓰는 지금은 그게 나).
// ponytail: 계정이 둘 이상이고 이메일이 다르면 못 고른다 — 그때는 User 에 googleEmail 칸을 두고 이어 붙일 것.
export function pickGateUser<T extends { email: string }>(users: T[], gateEmail: string): T | null {
  const email = gateEmail.trim().toLowerCase();
  if (!email) return null;
  return users.find((u) => u.email.toLowerCase() === email) ?? (users.length === 1 ? users[0] : null);
}

// 브라우저는 "/\evil.com" 의 백슬래시를 슬래시로 바꿔 "//evil.com"(프로토콜 상대 URL)로 해석 →
// 백슬래시·제어문자를 거부하고, 마지막으로 실제 URL 파싱 결과의 origin 이 바뀌지 않는지 확인.
export function isSafeInternalPath(p: string | undefined): boolean {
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
