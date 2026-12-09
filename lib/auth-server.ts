// Route Handler / Server Action / 서버 컴포넌트 공용 인증 헬퍼.
// proxy.ts 가 1차로 막지만, 여기서도 세션 토큰(쿠키 또는 Bearer)을 직접 검증한다 — 프록시가 우회되는
// 경우(Next 의 proxy 우회 취약점 등)에 클라이언트가 보낸 x-user-id 헤더를 믿으면 남의 계정으로
// 동작할 수 있기 때문. 요청당 한 번만 검증(React cache).
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifySession, type SessionPayload } from "@/lib/session";

export const currentSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  let token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const m = /^Bearer\s+(.+)$/i.exec((await headers()).get("authorization") ?? "");
    token = m?.[1];
  }
  return token ? verifySession(token) : null;
});

export async function requireUserId(): Promise<number> {
  const session = await currentSession();
  const id = session ? Number.parseInt(session.sub, 10) : NaN;
  if (!Number.isFinite(id)) {
    throw new Error("UNAUTHENTICATED");
  }
  return id;
}

// 페이지·서버 액션용: 로그인 안 돼 있으면 /login 으로 (API 라우트는 requireUserId + 401).
export async function requireUserIdOrLogin(): Promise<number> {
  const session = await currentSession();
  const id = session ? Number.parseInt(session.sub, 10) : NaN;
  if (!Number.isFinite(id)) redirect("/login");
  return id;
}
