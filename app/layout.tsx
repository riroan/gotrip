import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegister } from "@/lib/sw-register";

// Geist — Vercel의 sans-serif. 숫자가 좁아 여행 일정의 시간/좌표 표시에 가독성 좋음.
// Geist Mono 는 좌표·시간·거리 같은 tabular 숫자용.
const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "gotrip",
  description: "여행 일정 플래너",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "gotrip",
    // 기기별 실행 스플래시 (app/splash/[size]). media 는 CSS 해상도 × DPR 과 정확히 일치해야 함.
    startupImage: [
      ["1206x2622", 402, 874],
      ["1320x2868", 440, 956],
      ["1179x2556", 393, 852],
      ["1290x2796", 430, 932],
      ["1170x2532", 390, 844],
    ].map(([size, w, h]) => ({
      url: `/splash/${size}`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)`,
    })),
  },
  // 다크 onlt UI — Safari 가 폼 컨트롤·스크롤바·기본 배경을 다크 톤으로 그림.
  // 이 hint 가 없으면 input/select 의 native chrome 이 라이트 모드 기본값으로 떠
  // 페이지 다크 배경 위에 흰 박스가 박힘.
  other: {
    // 라이트 테마(설정)도 있어 둘 다 허용 — 실제 값은 html 의 color-scheme(테마별)이 정함
    "color-scheme": "dark light",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a111e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("gotrip:theme")||"dark";var d=document.documentElement;d.dataset.theme=t;var l=t==="light"||(t==="auto"&&matchMedia("(prefers-color-scheme: light)").matches);var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=l?"#f5f7fb":"#0a111e";if(!navigator.onLine){d.dataset.offline="";addEventListener("online",function(){delete d.dataset.offline},{once:true})}}catch(e){}`;

const renderedAt = () => Date.now();

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // 요청마다 다른 nonce (proxy.ts) — 여기서 헤더를 읽어서 모든 화면이 요청 때 그려짐. 미리 만들어 둔(static)
  // 화면에는 nonce 를 못 넣어 스크립트가 전부 막힘
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="ko"
      className={`h-full antialiased ${geistSans.variable} ${geistMono.variable}`}
      data-theme="dark"
      // 테마 스크립트가 하이드레이션 전에 data-theme 를 바꿈
      suppressHydrationWarning
    >
      <head>
        {/* 화면 테마(다크/라이트/자동) — 첫 페인트 전에 적용해 깜빡임 없게. 상태바 색(theme-color)도 맞춤.
            신호 없이 켰으면 지도 칸을 처음부터 한 줄로 (data-offline, globals.css) — 큰 빈 칸이 보였다가 접히며 일정이 밀렸음. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* 이 화면을 그린 시각 — 어제 저장해 둔 화면으로 열려도 처음엔 같은 날짜로 이어 붙음 (use-trip-local-date.ts) */}
      <body className="min-h-full flex flex-col" data-rendered-at={renderedAt()}>
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
