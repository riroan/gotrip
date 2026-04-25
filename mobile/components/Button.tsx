import { Pressable, Text, ActivityIndicator, View } from "react-native";
import type { PressableProps } from "react-native";
import { cn } from "@/lib/utils";
import { colors } from "@/lib/theme";

// 웹 components/ui/button.tsx 의 RN 포트.
// variants: primary (cyan) / tonal (elevated) / ghost / danger
// sizes: sm / md / lg — 시각 사이즈 + hitSlop 으로 모바일 터치 영역 확장.

type Variant = "primary" | "tonal" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

type ButtonProps = Omit<PressableProps, "children"> & {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  loading?: boolean;
  children?: React.ReactNode;
};

const sizeClass: Record<
  Size,
  { box: string; text: string; minHeight: number }
> = {
  sm: { box: "h-8 px-3", text: "text-caption", minHeight: 32 },
  md: { box: "h-10 px-4", text: "text-body", minHeight: 40 },
  lg: { box: "h-12 px-5", text: "text-body", minHeight: 48 },
};

const variantBox: Record<Variant, string> = {
  primary: "bg-cyan",
  tonal: "bg-elevated border border-line",
  ghost: "bg-transparent",
  danger: "bg-transparent",
};

const variantText: Record<Variant, string> = {
  primary: "text-app",
  tonal: "text-text",
  ghost: "text-text-2",
  danger: "text-danger",
};

export function Button({
  variant = "primary",
  size = "md",
  full,
  loading,
  disabled,
  children,
  className,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      disabled={isDisabled}
      // 24px 미만 시각 사이즈 / sm 의 경우 hit 영역 확장.
      hitSlop={size === "sm" ? 6 : undefined}
      className={cn(
        "rounded-md flex-row items-center justify-center",
        sizeClass[size].box,
        variantBox[variant],
        full && "w-full",
        isDisabled && "opacity-50",
        className as string,
      )}
      style={({ pressed }) => [
        pressed && !isDisabled
          ? { transform: [{ scale: 0.97 }] }
          : null,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "primary" ? colors.app : colors.text}
        />
      ) : typeof children === "string" ? (
        <Text
          className={cn(
            "font-semibold",
            sizeClass[size].text,
            variantText[variant],
          )}
        >
          {children}
        </Text>
      ) : (
        <View className="flex-row items-center" style={{ gap: 6 }}>
          {children}
        </View>
      )}
    </Pressable>
  );
}
