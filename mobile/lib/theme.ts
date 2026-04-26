// 디자인 토큰 — tailwind.config.js 의 1:1 미러.
// inline style 들이 hex 직접 쓰는 대신 여기서 import.
// 토큰 변경 시 tailwind.config.js + 이 파일 둘 다 업데이트.

export const colors = {
  // surface (z축 4단계)
  app: "#0a111e",
  surface: "#121a2b",
  elevated: "#1a2438",
  overlay: "#243049",

  // text — 모두 surface(#121a2b) 위에서 ≥3:1 (WCAG AA 대형 텍스트) 보장.
  text: "#f4f6fa",
  text2: "#c7ccd9",
  text3: "#8a93a8",
  text4: "#6a7485",
  // 항상 흰색 — destructive 위 아이콘 등 (다크모드와 무관한 고정 흰).
  white: "#ffffff",

  // line
  line: "#1f2a41",
  line2: "#2c3a58",

  // accent (Day colors)
  cyan: "#5eebdb",
  violet: "#a78bfa",
  amber: "#f5b041",
  // primary accent state 변형 — 다크 배경에서 hover/pressed 시 사용.
  cyanHover: "#3dccba",
  cyanActive: "#2ca895",

  // category
  food: "#ff7a99",
  sight: "#6dd39b",
  cafe: "#f5b041",
  stay: "#a78bfa",

  // semantic
  danger: "#ff7a99",
  warn: "#f5b041",
  ok: "#6dd39b",
  destructive: "#ff4757",

  // 모달 backdrop — 4 곳 동기화 위해 단일 토큰화.
  backdrop: "rgba(0, 0, 0, 0.6)",
} as const;

// hex → rgb tuple. tintedSurface, withAlpha 헬퍼에서 사용.
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const v = parseInt(
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h,
    16,
  );
  return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
}

// 임의 hex / rgb 색에 alpha 적용. inline rgba(...) 인라인 작성 회피.
export function withAlpha(color: string, alpha: number): string {
  if (color.startsWith("rgb")) {
    // rgb(...) → rgba(...)
    return color.replace(/^rgb\(/, "rgba(").replace(/\)$/, `, ${alpha})`);
  }
  const [r, g, b] = hexToRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// font family — _layout.tsx 가 dash 네이밍으로 등록한 weight variant 매핑.
export const fonts = {
  sans: "Geist",
  mono: "GeistMono",
} as const;

// font weight 토큰 — inline 숫자 문자열 분포 정리.
export const weights = {
  regular: "400" as const,
  medium: "500" as const,
  semibold: "600" as const,
  bold: "700" as const,
};

// 자주 쓰는 텍스트 스타일 프리셋 — 같은 패턴 N번 반복하지 않도록.
// (RN inline style 객체로 직접 spread 해서 사용)
export const text = {
  // 디스플레이 / 헤딩 — 화면 타이틀.
  display: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontWeight: "700" as const,
    fontSize: 26,
    letterSpacing: -0.6,
    lineHeight: 30,
  },
  heading: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontWeight: "700" as const,
    fontSize: 21,
    letterSpacing: -0.3,
    lineHeight: 26,
  },
  // 카드/섹션 타이틀.
  title: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontWeight: "700" as const,
    fontSize: 17,
    letterSpacing: -0.2,
  },
  // 본문.
  body: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  bodyS: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 18,
  },
  // 부속/메타.
  meta: {
    color: colors.text3,
    fontFamily: fonts.sans,
    fontSize: 12,
  },
  // 더 작은 메타 (인라인 fontSize: 11/10 패턴 정리용).
  metaSm: {
    color: colors.text3,
    fontFamily: fonts.sans,
    fontSize: 11,
    lineHeight: 14,
  },
  metaXs: {
    color: colors.text3,
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 13,
  },
  // mono uppercase eyebrow / chip — DAY 라벨, STEP 인디케이터, "N PLACES" 등.
  // tabular-nums: 숫자 폭 고정 — 리스트에서 정렬 안정.
  eyebrow: {
    color: colors.text3,
    fontFamily: fonts.mono,
    fontWeight: "700" as const,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: "uppercase" as const,
    fontVariant: ["tabular-nums"] as const,
  },
  // 더 작은 eyebrow (10px) — pill / 칩 내부.
  eyebrowSm: {
    color: colors.text3,
    fontFamily: fonts.mono,
    fontWeight: "700" as const,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase" as const,
    fontVariant: ["tabular-nums"] as const,
  },
  monoMeta: {
    color: colors.text3,
    fontFamily: fonts.mono,
    fontSize: 12,
    fontVariant: ["tabular-nums"] as const,
  },
} as const;

// 아이콘 stroke 두께 토큰 — 크기별 시각 비율 일관성.
// sm (14-16px) → 1.75 / md (18px) → 2.0 / lg (20-24px) → 2.25
export const strokeWidths = {
  sm: 1.75,
  md: 2,
  lg: 2.25,
} as const;

// 4-grid spacing 토큰 — 인라인 padding/margin/gap 통일.
// 표기: space[4] = 16px (수치 = px). 기존 코드의 4의 배수 사용처 그대로 매핑.
export const space = {
  px: 1,
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

// 자주 쓰는 일반 surface — input, chip, card 배경.
export const surfaces = {
  cardSurface: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  elevatedSurface: {
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.line,
  },
} as const;

// 라운딩 — borderRadius.
export const radii = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 9999,
} as const;

// 그림자 토큰 — 인라인 shadowOffset/Opacity/Radius/elevation 정리.
// card: 작은 카드/Pin 용. float: FAB / DragPreview 용.
export const shadows = {
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  float: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
} as const;
