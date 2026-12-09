import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker에 최소 노드 번들만 넣기 위해 standalone 출력. Dockerfile이 이 디렉토리 사용.
  output: "standalone",

  // 빌드마다 다른 ID — 클라이언트 번들과 서버(/api/version)에 같은 값이 인라인됨. 홈 화면 앱이
  // 배포 전 JS 로 계속 떠 있으면 두 값이 달라져 "새 버전" 안내를 띄움 (lib/update-notice.tsx).
  env: {
    APP_BUILD_ID: process.env.GIT_SHA || String(Date.now()),
  },

  // LAN 상의 실제 모바일 기기에서 개발 서버로 접속할 때 HMR 허용.
  allowedDevOrigins: ["192.168.0.9"],

  // 보안 헤더. CSP 는 Google Maps(스크립트·타일·폰트 다수 도메인) 때문에 보류 — 대신
  // 클릭재킹·MIME 스니핑 방지 등 부작용 없는 것만.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // 개인용 앱 — 로그인 화면 등이 검색엔진에 색인되지 않게
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // 다른 사이트의 iframe 안에 넣지 못하게 (클릭재킹)
          { key: "X-Frame-Options", value: "DENY" },
          // 스크립트 출처 제한(script-src)은 Maps 때문에 보류. 대신 부작용 없는 지시어만:
          // 플러그인 차단, <base> 주입으로 상대경로 가로채기 방지, 폼 전송은 같은 출처로만.
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
          // Google Maps 키의 HTTP referrer 제한이 동작하려면 origin 은 보내야 함 → strict-origin 계열
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // 위치는 Today 탭에서 사용, 나머지 센서는 차단
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          // 다른 사이트 창과 window 참조를 끊고(탭 가로채기·XS-Leak 방어), 우리 응답을 다른 사이트가
          // 끌어다 쓰지 못하게. 팝업 로그인 같은 건 안 써서 영향 없음.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          // HTTPS(Ingress TLS) 에서만 의미 — HTTP 로 접속하면 브라우저가 무시
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
      {
        // service worker 스크립트는 항상 재검증 → 배포 후 새 sw.js 가 바로 반영
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },

  // v1 에선 이미지 업로드 없음. 외부 Google Maps 이미지는 직접 img 태그 (Next/Image 최적화 미사용)로
  // 받아도 문제없음. Places photo URL 쓰게 되면 remotePatterns 추가.
};

export default nextConfig;
