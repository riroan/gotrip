// 인증 프록시. Next.js 16에서 middleware → proxy 로 파일명 변경됨. Edge runtime.
// - /login, 정적 자산, Next 내부 경로는 통과
// - 그 외는 세션 쿠키 또는 Authorization: Bearer 검증. 둘 다 없거나 무효면
//   웹 페이지(GET) 는 /login 으로, API/그 외는 401 JSON 으로 응답.
import { NextResponse, type NextRequest } from "next/server";
import { API_CSP, newNonce, pageCsp } from "@/lib/csp";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_MAX_AGE_SEC,
  SESSION_RENEW_AFTER_SEC,
  signSession,
  verifySession,
} from "@/lib/session";

function extractBearer(authHeader: string | null): string | undefined {
  if (!authHeader) return undefined;
  const m = /^Bearer\s+(.+)$/i.exec(authHeader);
  return m?.[1];
}

// 요청의 Origin 이 이 서버(Host / 리버스 프록시의 X-Forwarded-Host)와 같은지
function isSameOrigin(origin: string, req: NextRequest): boolean {
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false; // "null" 등
  }
  const allowed = [req.headers.get("host"), req.headers.get("x-forwarded-host")?.split(",")[0]?.trim()];
  return allowed.some((h) => h && h === host);
}

// 다음 단계로 넘기면서 보안 헤더를 붙임. Next 는 요청에 실린 CSP 에서 nonce 를 읽어 자기 스크립트에 달아 줌.
// 클라이언트가 보낸 x-user-*·x-nonce 는 덮어쓰거나 지움 (사용자 식별은 lib/auth-server.ts 가 토큰으로 직접).
function pass(req: NextRequest): NextResponse {
  const headers = new Headers(req.headers);
  headers.delete("x-user-id");
  headers.delete("x-user-email");
  let csp = API_CSP;
  if (!req.nextUrl.pathname.startsWith("/api/")) {
    const nonce = newNonce();
    csp = pageCsp(nonce);
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
  }
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 로그인 화면과 읽기 전용 공유 페이지(/s/<token>)·캘린더 구독(/cal/<token>)은 세션 없이 — 토큰은 각자 직접 확인
  if (pathname === "/login" || pathname.startsWith("/s/") || pathname.startsWith("/cal/")) return pass(req);

  // CSRF 2중 방어 — 쿠키는 SameSite=Lax 라 다른 사이트의 POST 에 안 실리지만, 혹시 몰라
  // 다른 출처(Origin)에서 온 API 쓰기 요청은 거절. 네이티브(Bearer)는 Origin 을 안 보내서 영향 없음.
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    if (origin && !isSameOrigin(origin, req)) {
      return NextResponse.json({ error: "bad_origin" }, { status: 403 });
    }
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
    // 원래 주소의 ?tab= 같은 쿼리가 /login 에 그대로 붙던 것 — next= 안에만 담음
    loginUrl.search = "";
    const fromPath = pathname + search;
    // 보호된 경로에서 왔을 때만 next= 달아 로그인 후 복귀
    if (fromPath !== "/") {
      loginUrl.searchParams.set("next", fromPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  const res = pass(req);

  // 쓰고 있는 웹 세션은 7일마다 새 토큰으로 (30일 고정 만료 → 쓰는 동안은 안 끊김).
  // 버전(ver)은 그대로 실어서, 이미 끊긴(무효화된) 세션이 이걸로 되살아나지 않음.
  const fromCookie = !!req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (fromCookie && session.iat && Date.now() / 1000 - session.iat > SESSION_RENEW_AFTER_SEC) {
    const fresh = await signSession({ sub: session.sub, email: session.email, ver: session.ver });
    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: fresh,
      maxAge: SESSION_MAX_AGE_SEC,
      ...SESSION_COOKIE_OPTIONS,
    });
  }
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
