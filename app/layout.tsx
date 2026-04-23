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
  },
};

export const viewport: Viewport = {
  themeColor: "#0a111e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  userScalable: false,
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
