import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand-colors";

// iOS 홈 화면 앱 실행 스플래시 (apple-touch-startup-image).
// iOS 는 manifest 로 스플래시를 만들지 않고, 기기 해상도와 정확히 맞는 이미지가 없으면
// 실행 순간 빈 화면을 보여줌. layout.tsx 의 metadata.appleWebApp.startupImage 가 기기별
// media query 로 이 경로를 가리킴. 배경은 앱 배경(--color-app)과 같아 첫 페인트까지 이음매 없음.
const SPLASH_SIZES = {
  "1206x2622": [1206, 2622], // iPhone 16 Pro
  "1320x2868": [1320, 2868], // iPhone 16 Pro Max
  "1179x2556": [1179, 2556], // iPhone 15 Pro / 15 / 16
  "1290x2796": [1290, 2796], // iPhone 15 Pro Max / 15 Plus / 16 Plus
  "1170x2532": [1170, 2532], // iPhone 12–14
} as const;

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const dims = SPLASH_SIZES[size as keyof typeof SPLASH_SIZES];
  if (!dims) return new Response("not found", { status: 404 });
  const [width, height] = dims;
  const dot = Math.round(width * 0.045);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#0a111e",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: dot / 5, alignItems: "center" }}>
          <div style={{ width: dot, height: dot, borderRadius: 9999, background: BRAND.cyan }} />
          <div style={{ width: dot, height: dot, borderRadius: 9999, background: BRAND.violet }} />
          <div style={{ width: dot, height: dot, borderRadius: 9999, background: BRAND.amber }} />
        </div>
      </div>
    ),
    {
      width,
      height,
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  );
}
