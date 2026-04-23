// 인증 프록시. Next.js 16에서 middleware → proxy 로 파일명 변경됨. Edge runtime.
// - /login, 정적 자산, Next 내부 경로는 통과
// - 그 외는 세션 쿠키 검증. 없거나 무효면 /login?next=<원래경로> 로 리다이렉트
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/session";

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 인증 페이지와 로그아웃 API는 세션 검증 건너뛰기
  if (pathname === "/login" || pathname === "/api/auth/logout") {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySession(token) : null;

  if (!session) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    const fromPath = pathname + search;
    // 보호된 경로에서 왔을 때만 next= 달아 로그인 후 복귀
    if (fromPath !== "/") {
      loginUrl.searchParams.set("next", fromPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  // 세션 정보 요청 헤더에 주입 (서버 컴포넌트에서 읽을 수 있게)
  const res = NextResponse.next();
  res.headers.set("x-user-id", session.sub);
  res.headers.set("x-user-email", session.email);
  return res;
}

// Next/정적/이미지 경로는 매치에서 제외 → 그 외 모든 경로에 적용
export const config = {
  matcher: [
    /*
     * 다음 경로는 제외:
     * - _next/static (정적 자산)
     * - _next/image (이미지 최적화)
     * - favicon.ico, manifest.json, icon.png 등 공개 파일
     * - api/auth/* (로그인/로그아웃은 자체 처리, 위 pathname 조건과 이중 가드)
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|icon.png|apple-icon.png|api/auth).*)",
  ],
};
