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

// Day 액센트 — 6 색 순환. 4박+ 여행에서도 인접 Day 시각 구분 가능.
// 다크 배경 (#121a2b) 위에서 ≥3:1 대비를 가진 톤으로 선별.
export const DAY_ACCENTS = [
  colors.cyan, // #5eebdb — 청록
  colors.violet, // #a78bfa — 보라
  colors.amber, // #f5b041 — 황색
  "#f78fa7", // 핑크 (food/danger 와 다른 hue)
  "#7dd3fc", // 하늘색
  "#86efac", // 라임
] as const;

export function dayAccent(dayNumber: number): string {
  return DAY_ACCENTS[(dayNumber - 1) % DAY_ACCENTS.length];
}

// hex → rgb tuple. tintedSurface 내부.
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

// surface (#121a2b) 에 임의 accent 색을 4% 섞은 톤. DayBox 배경에 사용.
// 모든 hex 입력 처리 — 새 accent 추가 시 함수 수정 불필요.
export function tintedSurface(accent: string, t = 0.04): string {
  const surface = hexToRgb(colors.surface);
  const a = accent.startsWith("#") ? hexToRgb(accent) : surface;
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
