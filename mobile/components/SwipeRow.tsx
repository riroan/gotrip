import { useRef } from "react";
import { Pressable, View } from "react-native";
import Swipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import { Trash2 } from "lucide-react-native";

// 좌측 swipe → 우측에 빨간 trash 액션 노출. 탭 → onDelete.
// react-native-gesture-handler 의 Reanimated Swipeable 사용 — iOS Mail 스타일.
type Props = {
  children: React.ReactNode;
  onDelete: () => void;
  // 우측 액션 영역 width (기본 76).
  actionWidth?: number;
  // outer container radius — 액션 우측이 이 만큼 라운드.
  radius?: number;
};

export function SwipeRow({
  children,
  onDelete,
  actionWidth = 76,
  radius = 16,
}: Props) {
  const ref = useRef<SwipeableMethods>(null);

  return (
    <Swipeable
      ref={ref}
      friction={2}
      rightThreshold={actionWidth / 2}
      overshootRight={false}
      renderRightActions={() => (
        <View
          style={{
            width: actionWidth,
            paddingLeft: 4,
          }}
        >
          <Pressable
            onPress={() => {
              ref.current?.close();
              onDelete();
            }}
            style={({ pressed }) => [
              {
                flex: 1,
                backgroundColor: "#ff7a99",
                borderTopRightRadius: radius,
                borderBottomRightRadius: radius,
                alignItems: "center",
                justifyContent: "center",
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Trash2 size={22} color="#0a111e" strokeWidth={1.75} />
          </Pressable>
        </View>
      )}
      containerStyle={{ borderRadius: radius, overflow: "hidden" }}
    >
      {children}
    </Swipeable>
  );
}
