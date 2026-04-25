// 디자인 토큰 — tailwind.config.js 의 1:1 미러.
// inline style 들이 hex 직접 쓰는 대신 여기서 import.
// 토큰 변경 시 tailwind.config.js + 이 파일 둘 다 업데이트.

export const colors = {
  // surface (z축 4단계)
  app: "#0a111e",
  surface: "#121a2b",
  elevated: "#1a2438",
  overlay: "#243049",

  // text
  text: "#f4f6fa",
  text2: "#c7ccd9",
  text3: "#8a93a8",
  text4: "#525c73",

  // line
  line: "#1f2a41",
  line2: "#2c3a58",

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
  destructive: "#ff4757",
} as const;

// font family — _layout.tsx 가 dash 네이밍으로 등록한 weight variant 매핑.
export const fonts = {
  sans: "Geist",
  mono: "GeistMono",
} as const;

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
  // mono uppercase eyebrow / chip — DAY 라벨, STEP 인디케이터, "N PLACES" 등.
  eyebrow: {
    color: colors.text3,
    fontFamily: fonts.mono,
    fontWeight: "700" as const,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: "uppercase" as const,
  },
  monoMeta: {
    color: colors.text3,
    fontFamily: fonts.mono,
    fontSize: 12,
  },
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
