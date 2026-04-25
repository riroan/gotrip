import { View, Text } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import { IconButton } from "@/components/IconButton";

// 트립 상세 — Phase 6 에서 Plan/Map 토글 + DayBox + DayItem 으로 채울 예정.
export default function TripDetail() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <View
      className="flex-1 bg-app"
      style={{ paddingTop: insets.top, paddingHorizontal: 20 }}
    >
      <View
        className="flex-row items-center"
        style={{ gap: 8, paddingVertical: 12 }}
      >
        <IconButton label="뒤로" onPress={() => router.back()}>
          <ChevronLeft size={22} color="#8a93a8" strokeWidth={1.75} />
        </IconButton>
        <Text className="text-text font-bold text-heading">Trip #{id}</Text>
      </View>
      <View className="flex-1 items-center justify-center">
        <Text className="text-text-3 text-body-s">
          Phase 6 에서 Plan / Map 들어옴.
        </Text>
      </View>
    </View>
  );
}
