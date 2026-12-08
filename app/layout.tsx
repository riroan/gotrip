import type { Metadata, Viewport } from "next";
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
    "color-scheme": "dark",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a111e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ko"
      className={`h-full antialiased ${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
