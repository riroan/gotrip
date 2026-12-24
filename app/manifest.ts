import type { MetadataRoute } from "next";

// Next.js 가 자동으로 /manifest.webmanifest 엔드포인트로 서브.
// app/icon.tsx 로 생성된 아이콘을 참조 (/icon 경로 Next 해싱된 URL).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "gotrip",
    short_name: "gotrip",
    description: "여행 일정 플래너",
    // ?source=pwa — 홈 화면 아이콘으로 실행했을 때만 진행 중 여행으로 바로 이동 (app/(app)/page.tsx).
    // iOS 는 "홈 화면에 추가" 시점의 값을 저장하므로 기존 설치는 다시 추가해야 적용됨.
    start_url: "/?source=pwa",
    display: "standalone",
    // orientation 미지정 — 가로 회전 허용. 지도 fullscreen 에서 가로가 더 유용하고
    // landscape safe-area 좌우 인셋 처리(layout, map-view, OfflineIndicator)는 이미 됨.
    // 본문 --color-app 과 동일. 다른 값을 쓰면 iOS PWA 진입 splash → 첫 페인트 사이에 색차 flash.
    background_color: "#0a111e",
    theme_color: "#0a111e",
    // 홈 화면 아이콘 길게 누르기 메뉴 (안드로이드·데스크톱 크롬). 아이폰은 단축어 앱에서 같은 주소를 열면 됨.
    shortcuts: [
      { name: "경비 기록", short_name: "경비", url: "/go/record" },
      { name: "오늘 일정", short_name: "오늘", url: "/go/today" },
      { name: "살 것", short_name: "살 것", url: "/go/buy" },
    ],
    // 구글 지도·블로그에서 '공유' → gotrip (안드로이드). 아이폰은 설정의 바로가기 안내대로 단축어로.
    share_target: { action: "/go/spot", method: "GET", params: { title: "title", text: "text", url: "url" } },
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
