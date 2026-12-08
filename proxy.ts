// 인증 프록시. Next.js 16에서 middleware → proxy 로 파일명 변경됨. Edge runtime.
// - /login, 정적 자산, Next 내부 경로는 통과
// - 그 외는 세션 쿠키 또는 Authorization: Bearer 검증. 둘 다 없거나 무효면
//   웹 페이지(GET) 는 /login 으로, API/그 외는 401 JSON 으로 응답.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/session";

function extractBearer(authHeader: string | null): string | undefined {
  if (!authHeader) return undefined;
  const m = /^Bearer\s+(.+)$/i.exec(authHeader);
  return m?.[1];
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 인증 페이지와 로그아웃 API는 세션 검증 건너뛰기
  if (pathname === "/login" || pathname === "/api/auth/logout") {
    return NextResponse.next();
  }

  // 쿠키 (웹) > Authorization Bearer (네이티브 / 외부 클라이언트) 순서로 토큰 추출.
  const token =
    req.cookies.get(SESSION_COOKIE_NAME)?.value ??
    extractBearer(req.headers.get("authorization"));
  const session = token ? await verifySession(token) : null;

  if (!session) {
    // API 호출 (native/외부 클라이언트) 은 redirect 대신 401 JSON 으로 — 클라이언트가
    // 로그인 HTML 을 받아 파싱 시도하지 않게.
    const isApi = pathname.startsWith("/api/");
    if (isApi) {
      return NextResponse.json(
        { error: "unauthenticated" },
        { status: 401 },
      );
    }
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    const fromPath = pathname + search;
    // 보호된 경로에서 왔을 때만 next= 달아 로그인 후 복귀
    if (fromPath !== "/") {
      loginUrl.searchParams.set("next", fromPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  // 세션 정보를 "요청" 헤더로 주입 (서버 컴포넌트·라우트가 headers() 로 읽음).
  // 클라이언트가 보낸 같은 이름 헤더는 덮어써서 위조 불가. 응답 헤더로는 내보내지 않음.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-user-id", session.sub);
  requestHeaders.set("x-user-email", session.email);
  return NextResponse.next({ request: { headers: requestHeaders } });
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
     * - manifest.webmanifest, icon, apple-icon: iOS "홈 화면에 추가" 는 로그인 화면에서도
     *   할 수 있어야 함 — 세션 없이 /login 으로 리다이렉트되면 앱 이름·standalone·아이콘을 못 읽음
     * - sw.js: service worker 스크립트는 리다이렉트 응답이면 등록/업데이트 실패
     * - api/health: k8s 프로브 (세션 없음)
     * - api/version: 새 배포 감지용 빌드 ID (민감 정보 없음)
     * - splash: iOS 실행 스플래시 이미지 (홈 화면 추가 시 로그인 전에도 받아야 함)
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|manifest.webmanifest|icon|apple-icon|splash/|sw\\.js|api/auth|api/health|api/version).*)",
  ],
};
