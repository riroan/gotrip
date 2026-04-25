// 카테고리 / Day accent 색 매핑 — 여러 컴포넌트에서 같은 로직 재사용.
import { colors } from "./theme";

// 카테고리 → 색상 (좌측 categorical bar, dot).
export function catColor(c: string | null): string {
  switch (c) {
    case "food":
      return colors.food;
    case "sight":
      return colors.sight;
    case "cafe":
      return colors.cafe;
    case "stay":
      return colors.stay;
    default:
      return colors.text3;
  }
}

// Day 액센트 — Day 인덱스에 cyan/violet/amber 순환 적용.
export const DAY_ACCENTS = [
  colors.cyan,
  colors.violet,
  colors.amber,
] as const;

export function dayAccent(dayNumber: number): string {
  return DAY_ACCENTS[(dayNumber - 1) % DAY_ACCENTS.length];
}

// surface (#121a2b) 에 accent 색을 4% 섞은 톤. DayBox 배경에 사용.
// hex 문자열 두 개를 mix.
export function tintedSurface(accent: string): string {
  const surface: [number, number, number] = [0x12, 0x1a, 0x2b];
  const accentRgb: Record<string, [number, number, number]> = {
    [colors.cyan]: [0x5e, 0xeb, 0xdb],
    [colors.violet]: [0xa7, 0x8b, 0xfa],
    [colors.amber]: [0xf5, 0xb0, 0x41],
  };
  const a = accentRgb[accent] ?? surface;
  const t = 0.04;
  const r = Math.round(surface[0] * (1 - t) + a[0] * t);
  const g = Math.round(surface[1] * (1 - t) + a[1] * t);
  const b = Math.round(surface[2] * (1 - t) + a[2] * t);
  return `rgb(${r},${g},${b})`;
}

// 카테고리 라벨 — PlaceSheet 칩, 미래의 필터 등.
export const CATEGORY_OPTIONS = [
  { key: "food" as const, label: "식당", dot: colors.food },
  { key: "sight" as const, label: "관광", dot: colors.sight },
  { key: "cafe" as const, label: "카페", dot: colors.cafe },
  { key: "stay" as const, label: "숙소", dot: colors.stay },
  { key: "etc" as const, label: "기타", dot: colors.text3 },
];

export type Category = (typeof CATEGORY_OPTIONS)[number]["key"];
