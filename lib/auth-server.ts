// Route Handler / Server Action / 서버 컴포넌트 공용 인증 헬퍼.
// proxy.ts 가 1차로 막지만, 여기서도 세션 토큰(쿠키 또는 Bearer)을 직접 검증한다 — 프록시가 우회되는
// 경우(Next 의 proxy 우회 취약점 등)에 클라이언트가 보낸 x-user-id 헤더를 믿으면 남의 계정으로
// 동작할 수 있기 때문. 요청당 한 번만 검증(React cache).
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifySession, type SessionPayload } from "@/lib/session";
import { prisma } from "@/lib/db";

export const currentSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  let token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const m = /^Bearer\s+(.+)$/i.exec((await headers()).get("authorization") ?? "");
    token = m?.[1];
  }
  const session = token ? await verifySession(token) : null;
  if (!session) return null;
  // 비밀번호 변경·"모든 기기에서 로그아웃" 으로 올라간 버전과 다르면 무효 (서명은 맞아도).
  const userId = Number.parseInt(session.sub, 10);
  if (!Number.isFinite(userId)) return null;
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { sessionVersion: true } });
    if (!user || user.sessionVersion !== (session.ver ?? 0)) return null;
  } catch {
    // DB 에 닿지 못하면 어차피 이 요청의 데이터 읽기·쓰기도 실패하므로 토큰 서명만으로 통과
    // (DB 장애 때 로그인 화면으로 튕기는 대신 오류 화면을 보여주기 위해).
  }
  return session;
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
  if (!Number.isFinite(id)) {
    // 서명은 맞는 쿠키가 있는데 무효 = 비밀번호 변경·다른 기기 로그아웃으로 끊긴 세션 → 이유를 알려줌
    const hasCookie = !!(await cookies()).get(SESSION_COOKIE_NAME)?.value;
    redirect(hasCookie ? "/login?error=session" : "/login");
  }
  return id;
}
