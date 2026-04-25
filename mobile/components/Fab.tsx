import { Pressable } from "react-native";
import type { PressableProps } from "react-native";
import { Plus } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cn } from "@/lib/utils";

// 우하단 floating action button — 56×56 cyan, glow 그림자 (RN 은 elevation 으로 근사).
type Props = Omit<PressableProps, "children"> & {
  label: string;
  className?: string;
};

export function Fab({ label, className, ...rest }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      className={cn(
        "absolute rounded-full bg-cyan items-center justify-center",
        className as string,
      )}
      style={({ pressed }) => [
        {
          width: 56,
          height: 56,
          right: 16,
          bottom: insets.bottom + 16,
          // iOS / Android 그림자
          shadowColor: "#5eebdb",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.35,
          shadowRadius: 16,
          elevation: 8,
        },
        pressed && { transform: [{ scale: 0.95 }] },
      ]}
      {...rest}
    >
      <Plus size={24} color="#0a111e" strokeWidth={2.25} />
    </Pressable>
  );
}
