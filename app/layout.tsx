import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/lib/sw-register";

export const metadata: Metadata = {
  title: "gotrip",
  description: "여행 일정 플래너",
  // manifest 는 app/manifest.ts 가 자동 제공
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "gotrip",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
