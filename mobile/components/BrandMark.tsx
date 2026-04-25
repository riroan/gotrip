import { View, Text } from "react-native";
import { cn } from "@/lib/utils";

// gotrip 로고 마크 — 웹 components/ui/brand-mark.tsx 의 RN 포트.
// 3개 컬러 도트 (cyan/violet/amber) + "gotrip" wordmark.
// size prop 으로 크기 결정 — 웹은 부모 fontSize 상속하지만 RN 은 명시적 사이즈가 자연스러움.
type Size = "sm" | "md" | "lg";

const sizes: Record<Size, { dot: number; text: string; gap: number }> = {
  sm: { dot: 5, text: "text-title", gap: 8 },
  md: { dot: 6, text: "text-heading", gap: 10 },
  lg: { dot: 8, text: "text-display", gap: 12 },
};

export function BrandMark({
  size = "md",
  showWordmark = true,
}: {
  size?: Size;
  showWordmark?: boolean;
}) {
  const s = sizes[size];
  return (
    <View
      className="flex-row items-center"
      style={{ gap: s.gap }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-col"
        style={{ gap: 1 }}
      >
        <View
          className="rounded-full bg-cyan"
          style={{ width: s.dot, height: s.dot }}
        />
        <View
          className="rounded-full bg-violet"
          style={{ width: s.dot, height: s.dot }}
        />
        <View
          className="rounded-full bg-amber"
          style={{ width: s.dot, height: s.dot }}
        />
      </View>
      {showWordmark && (
        <Text
          className={cn("text-text font-extrabold", s.text)}
          style={{ letterSpacing: -0.6 }}
        >
          gotrip
        </Text>
      )}
    </View>
  );
}
