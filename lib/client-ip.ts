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
export const loginRateKey = (ip: string) => `login:${ipBucket(ip)}`;

/** IPv6 는 한 집·한 서버가 /64 (주소 2^64 개)를 통째로 받음 — 주소를 바꿔 가며 제한을 피하지 못하게 앞 64비트로 묶음 */
export function ipBucket(raw: string): string {
  const ip = raw.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (!ip.includes(":")) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (v4) return v4[1];
  const [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return `${full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
