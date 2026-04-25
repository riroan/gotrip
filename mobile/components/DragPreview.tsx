import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { View } from "react-native";
import { Body } from "@/components/Text";
import { colors, radii } from "@/lib/theme";
import { catColor } from "@/lib/colors";

// 드래그 중 손가락 따라다니는 floating 카드.
type Props = {
  fingerY: SharedValue<number>;
  visible: boolean;
  placeName: string;
  category: string | null;
};

export function DragPreview({ fingerY, visible, placeName, category }: Props) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: fingerY.value - 28 }],
    opacity: visible ? 1 : 0,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: 0,
          left: 16,
          right: 16,
          zIndex: 1000,
          elevation: 1000,
        },
        style,
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 12,
          paddingVertical: 12,
          borderRadius: radii.md,
          backgroundColor: colors.elevated,
          borderWidth: 1,
          borderColor: colors.cyan,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.5,
          shadowRadius: 16,
          elevation: 12,
        }}
      >
        <View
          style={{
            width: 4,
            alignSelf: "stretch",
            borderRadius: radii.pill,
            backgroundColor: catColor(category),
          }}
        />
        <Body
          numberOfLines={1}
          style={{ fontWeight: "600", fontSize: 14, flex: 1 }}
        >
          {placeName}
        </Body>
      </View>
    </Animated.View>
  );
}
