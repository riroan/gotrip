import type { MetadataRoute } from "next";

// Next.js 가 자동으로 /manifest.webmanifest 엔드포인트로 서브.
// app/icon.tsx 로 생성된 아이콘을 참조 (/icon 경로 Next 해싱된 URL).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "gotrip",
    short_name: "gotrip",
    description: "여행 일정 플래너",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1220",
    theme_color: "#0b1220",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
