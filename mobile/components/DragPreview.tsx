import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { View, Text } from "react-native";

// 드래그 중 손가락 위치를 따라다니는 floating 프리뷰.
// 절대 위치 (top: 0) + transform translateY = fingerY - 28 (아이콘 높이 절반).
type Props = {
  fingerY: SharedValue<number>;
  visible: boolean;
  placeName: string;
  category: string | null;
};

const catColor = (c: string | null): string => {
  switch (c) {
    case "food":
      return "#ff7a99";
    case "sight":
      return "#6dd39b";
    case "cafe":
      return "#f5b041";
    case "stay":
      return "#a78bfa";
    default:
      return "#8a93a8";
  }
};

export function DragPreview({ fingerY, visible, placeName, category }: Props) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: fingerY.value - 24 }],
  }));

  if (!visible) return null;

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
          paddingVertical: 10,
          borderRadius: 12,
          backgroundColor: "#1a2438",
          borderWidth: 1,
          borderColor: "#5eebdb",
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
            height: 24,
            borderRadius: 9999,
            backgroundColor: catColor(category),
          }}
        />
        <Text
          numberOfLines={1}
          style={{
            color: "#f4f6fa",
            fontFamily: "Geist",
            fontWeight: "600",
            fontSize: 14,
            flex: 1,
          }}
        >
          {placeName}
        </Text>
      </View>
    </Animated.View>
  );
}
