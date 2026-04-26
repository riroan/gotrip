import { useEffect, useRef } from "react";
import { Animated, View, type ViewStyle, type StyleProp } from "react-native";
import { colors, radii } from "@/lib/theme";

// 펄스 애니메이션 박스 — 로딩 중 placeholder. opacity 0.6 → 1.0 반복.
export function Skeleton({
  width,
  height,
  radius = radii.sm,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.6,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[
        {
          width: width ?? "100%",
          height: height ?? 16,
          borderRadius: radius,
          backgroundColor: colors.elevated,
          opacity,
        },
        style,
      ]}
    />
  );
}

// Trip 리스트 카드 placeholder — TripCard 의 시각 형상 (좌측 컬러 바, 본문 2줄).
export function TripCardSkeleton() {
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radii.lg,
        backgroundColor: colors.surface,
      }}
    >
      <Skeleton width={4} height={56} radius={2} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width="60%" height={18} />
        <Skeleton width="40%" height={12} />
        <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
          <Skeleton width={56} height={20} radius={radii.pill} />
          <Skeleton width={72} height={20} radius={radii.pill} />
        </View>
      </View>
    </View>
  );
}
