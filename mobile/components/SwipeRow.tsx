import { useRef } from "react";
import { Pressable, View } from "react-native";
import Swipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import { Trash2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { colors, radii as r } from "@/lib/theme";

// 좌측 swipe → 우측에 빨간 trash 액션 노출. 탭 → onDelete.
// react-native-gesture-handler 의 ReanimatedSwipeable + 외부 View 마스크.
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
  radius = r.lg,
}: Props) {
  const ref = useRef<SwipeableMethods>(null);

  return (
    <View style={{ borderRadius: radius, overflow: "hidden" }}>
      <Swipeable
        ref={ref}
        friction={2}
        rightThreshold={actionWidth / 2}
        overshootRight={false}
        onSwipeableWillOpen={() => {
          Haptics.selectionAsync().catch(() => {});
        }}
        renderRightActions={() => (
          // 외부 View 가 layout (flex / center) 담당, Pressable 은 터치만 —
          // Pressable 의 style 함수형이 flex/center 를 무시하는 버그 회피.
          <View
            style={{
              width: actionWidth,
              paddingLeft: 4,
              backgroundColor: colors.destructive,
            }}
          >
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.destructive,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="삭제"
                onPress={() => {
                  ref.current?.close();
                  onDelete();
                }}
                style={({ pressed }) => [pressed && { opacity: 0.85 }]}
                hitSlop={12}
              >
                {/* destructive 빨강 위 아이콘 — 화이트 고정. theme 의 어떤
                    토큰도 흰색이 아니므로 hex 직접 사용. */}
                <Trash2 size={22} color="#ffffff" strokeWidth={2} />
              </Pressable>
            </View>
          </View>
        )}
      >
        {children}
      </Swipeable>
    </View>
  );
}
