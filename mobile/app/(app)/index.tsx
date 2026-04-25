import { View, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { useLogout } from "@/lib/auth";

// 임시 홈 — Phase 4 에서 트립 리스트 + TripCard 로 교체.
// 현재는 로그인 흐름 검증용: BrandMark + 로그아웃 버튼.
export default function Home() {
  const insets = useSafeAreaInsets();
  const logout = useLogout();

  return (
    <View
      className="flex-1 bg-app px-5"
      style={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}
    >
      <View className="flex-row items-center justify-between py-3 border-b border-line">
        <BrandMark size="sm" />
      </View>

      <View className="flex-1 items-center justify-center" style={{ gap: 16 }}>
        <Text className="text-text font-bold text-heading">로그인 OK</Text>
        <Text className="text-text-3 text-body-s">
          Phase 4 에서 트립 리스트 들어옴.
        </Text>
        <Button variant="tonal" onPress={() => logout.mutate()}>
          로그아웃
        </Button>
      </View>
    </View>
  );
}
