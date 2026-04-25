import { Pressable } from "react-native";
import type { PressableProps } from "react-native";
import { cn } from "@/lib/utils";

// 아이콘만 들어가는 버튼 — 32/40/48 사이즈, 모바일 hit 영역은 hitSlop 으로 확장.

type Size = "sm" | "md" | "lg";

const sizeClass: Record<Size, { box: string; hit: number }> = {
  sm: { box: "w-8 h-8", hit: 6 }, // 시각 32 + slop 6 → 44 hit
  md: { box: "w-10 h-10", hit: 4 }, // 40 + 4 → 48
  lg: { box: "w-12 h-12", hit: 0 }, // 48 충분
};

type Props = Omit<PressableProps, "children"> & {
  size?: Size;
  label: string; // 접근성 — 아이콘만 있을 때 필수
  children: React.ReactNode;
};

export function IconButton({
  size = "md",
  label,
  className,
  children,
  ...rest
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={sizeClass[size].hit}
      className={cn(
        "rounded-md items-center justify-center",
        sizeClass[size].box,
        className as string,
      )}
      style={({ pressed }) => [
        pressed ? { transform: [{ scale: 0.93 }], opacity: 0.85 } : null,
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
