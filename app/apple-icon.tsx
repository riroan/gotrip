import { ImageResponse } from "next/og";

// iOS 홈스크린 아이콘. 라운드 처리 iOS 가 자동으로 해주므로 사각형 full bleed.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            alignItems: "center",
          }}
        >
          <div style={{ width: 24, height: 24, borderRadius: 9999, background: "#5EEBDB" }} />
          <div style={{ width: 24, height: 24, borderRadius: 9999, background: "#A78BFA" }} />
          <div style={{ width: 24, height: 24, borderRadius: 9999, background: "#F5B041" }} />
        </div>
      </div>
    ),
    { ...size },
  );
}
