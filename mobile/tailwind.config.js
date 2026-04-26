/** @type {import('tailwindcss').Config} */
// gotrip 디자인 시스템 — 웹 app/globals.css @theme 블록의 1:1 포트.
// NativeWind v4 + Tailwind 3.4 (NativeWind 의 v4 지원이 안정화될 때까지 v3 형식 유지).
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./hooks/**/*.{js,ts,jsx,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // ─── surfaces (z축 4단계) ───
      colors: {
        app: "#0a111e",
        surface: "#121a2b",
        elevated: "#1a2438",
        overlay: "#243049",
        text: {
          DEFAULT: "#f4f6fa",
          2: "#c7ccd9",
          3: "#8a93a8",
          4: "#6a7485",
        },
        white: "#ffffff",
        line: {
          DEFAULT: "#1f2a41",
          2: "#2c3a58",
        },
        // accent (Day colors)
        cyan: "#5eebdb",
        violet: "#a78bfa",
        amber: "#f5b041",
        // category
        food: "#ff7a99",
        sight: "#6dd39b",
        cafe: "#f5b041",
        stay: "#a78bfa",
        // semantic
        danger: "#ff7a99",
        warn: "#f5b041",
        ok: "#6dd39b",
      },
      fontFamily: {
        sans: ["Geist"],
        mono: ["GeistMono"],
      },
      fontSize: {
        // px 그대로 — RN 은 rem 개념 없음. 웹 토큰에 비례 매핑.
        micro: ["11px", { lineHeight: "14px" }],
        caption: ["12px", { lineHeight: "16px" }],
        "body-s": ["13px", { lineHeight: "18px" }],
        body: ["15px", { lineHeight: "22px" }],
        title: ["17px", { lineHeight: "22px" }],
        heading: ["21px", { lineHeight: "26px" }],
        display: ["26px", { lineHeight: "30px" }],
      },
      borderRadius: {
        xs: "6px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "20px",
        pill: "9999px",
      },
      // 4-grid spacing — theme.ts space 토큰 미러. className 기반 styling 가능.
      spacing: {
        px: "1px",
        0: "0",
        0.5: "2px",
        1: "4px",
        1.5: "6px",
        2: "8px",
        2.5: "10px",
        3: "12px",
        3.5: "14px",
        4: "16px",
        5: "20px",
        6: "24px",
        7: "28px",
        8: "32px",
        10: "40px",
        12: "48px",
        16: "64px",
      },
    },
  },
  plugins: [],
};
