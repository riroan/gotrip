// 단일 출처 브랜드 컬러 (JS 측). CSS 토큰 (app/globals.css :root 의 --color-*) 과
// 값이 1:1 로 같아야 함 — Google Maps API · canvas · inline style 처럼 CSS var()
// 를 풀 수 없는 자리에서만 import 한다. 하나라도 바꾸면 globals.css 도 같이 갱신.

export const BRAND = {
  cyan: "#5eebdb",   // --color-cyan
  violet: "#a78bfa", // --color-violet / --color-stay
  amber: "#f5b041",  // --color-amber / --color-cafe / --color-warn
  rose: "#ff7a99",   // --color-food / --color-danger
  mint: "#6dd39b",   // --color-sight / --color-ok
  sky: "#7ba9d4",
} as const;

// 새 여행 / 여행 편집 폼의 색상 picker preset.
// useState<string> 같은 호출부와 호환되도록 string[] 으로 명시.
export const TRIP_COLOR_PRESETS: string[] = [
  BRAND.cyan,
  BRAND.violet,
  BRAND.amber,
  BRAND.rose,
  BRAND.mint,
  BRAND.sky,
];

// 지도 day별 polyline · marker accent (cyan/violet/amber 순환).
export const DAY_ACCENTS: string[] = [BRAND.cyan, BRAND.violet, BRAND.amber];
