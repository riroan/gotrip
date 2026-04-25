import { View, Pressable } from "react-native";
import type { PressableProps, ViewProps } from "react-native";
import { cn } from "@/lib/utils";

// 정적 카드 + 인터랙티브 (Pressable) 카드 두 가지.
// 디자인: bg-surface + border-line + rounded-lg.

export function Card({
  className,
  children,
  ...rest
}: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        "rounded-lg border border-line bg-surface p-4",
        className as string,
      )}
      {...rest}
    >
      {children}
    </View>
  );
}

export function PressableCard({
  className,
  children,
  ...rest
}: PressableProps & { className?: string }) {
  return (
    <Pressable
      className={cn(
        "rounded-lg border border-line bg-surface p-4",
        className as string,
      )}
      style={({ pressed }) => [
        pressed
          ? { transform: [{ scale: 0.99 }], opacity: 0.95 }
          : null,
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
