import { headers } from "next/headers";

// 클라이언트 IP. Ingress(Traefik)가 x-real-ip 를 세팅하고 x-forwarded-for 끝에 실제 접속 IP 를
// 붙임 → 클라이언트가 위조할 수 있는 왼쪽 값 대신 가장 오른쪽 값을 사용.
export async function clientIp(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = h.get("x-forwarded-for");
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last || "unknown";
}

// 로그인 실패 제한 — 웹 로그인(loginAction)과 토큰 발급(/api/auth/token)이 같은 버킷을 공유해
// 한쪽을 우회로로 쓸 수 없게. IP 당 10분에 실패 10회.
// 계정(이메일) 단위로는 걸지 않음 — 공격자가 주인 계정을 일부러 잠가버리는 걸 막기 위해.
export const LOGIN_FAIL_LIMIT = 10;
export const LOGIN_WINDOW_MS = 10 * 60 * 1000;
export const loginRateKey = (ip: string) => `login:${ip}`;
