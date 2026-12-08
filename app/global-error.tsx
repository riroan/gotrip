"use client";

// 루트 레이아웃까지 깨졌을 때의 최후 화면 (자체 <html> 필요). 스타일 시트가 없을 수 있어 인라인.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a111e",
          color: "#e6ebf5",
          fontFamily: "-apple-system, system-ui, sans-serif",
          textAlign: "center",
          padding: 24,
        }}
      >
        <div>
          <h1 style={{ fontSize: 20 }}>앱을 불러오지 못했어</h1>
          <button
            onClick={reset}
            style={{
              marginTop: 16,
              padding: "12px 20px",
              borderRadius: 12,
              border: "1px solid #2a3550",
              background: "#141d2e",
              color: "inherit",
              fontSize: 16,
            }}
          >
            다시 시도
          </button>
        </div>
      </body>
    </html>
  );
}
