import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand-colors";

// 동적 favicon + PWA 아이콘. Next.js 가 빌드 시 정적으로 내보냄.
// Remix v1 팔레트 (navy bg + cyan/violet/amber Day 컬러).

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#0b1220",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 112, // iOS squircle 가까운 rounding
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Day dots: 세로로 배치 — assets/logos/app-icon.svg 비율 (r=35, 중심간 82px → edge gap 12px) */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            alignItems: "center",
            position: "relative",
          }}
        >
          <div style={{ width: 70, height: 70, borderRadius: 9999, background: BRAND.cyan }} />
          <div style={{ width: 70, height: 70, borderRadius: 9999, background: BRAND.violet }} />
          <div style={{ width: 70, height: 70, borderRadius: 9999, background: BRAND.amber }} />
        </div>
      </div>
    ),
    { ...size },
  );
}
