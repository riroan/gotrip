import { Pressable } from "react-native";
import type { PressableProps } from "react-native";
import { Plus } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";

// 우하단 floating action button — 56×56 cyan.
// 단순한 inline style 객체 (함수형 / 외부 wrapper 없이) 로 안정적 렌더링.
type Props = Omit<PressableProps, "children" | "style"> & {
  label: string;
};

export function Fab({ label, ...rest }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        position: "absolute",
        right: 16,
        bottom: (insets.bottom || 0) + 16,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: colors.cyan,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
        shadowColor: colors.cyan,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
        elevation: 12,
      }}
      {...rest}
    >
      <Plus size={24} color={colors.app} strokeWidth={2.25} />
    </Pressable>
  );
}
