import { View, Text } from "react-native";

// 임시 toolchain 확인용 화면 — NativeWind 클래스가 잘 적용되는지 검증.
// Phase 3 (디자인 시스템 포팅) 에서 BrandMark + Login 으로 교체.
export default function Index() {
  return (
    <View className="flex-1 bg-app items-center justify-center px-6">
      <View className="flex-row items-center gap-2.5">
        <View className="flex-col gap-[1px]">
          <View className="w-1.5 h-1.5 rounded-full bg-cyan" />
          <View className="w-1.5 h-1.5 rounded-full bg-violet" />
          <View className="w-1.5 h-1.5 rounded-full bg-amber" />
        </View>
        <Text className="text-text font-extrabold text-display tracking-tighter">
          gotrip
        </Text>
      </View>
      <Text className="text-text-3 text-body-s mt-3">
        네이티브 부트스트랩 OK
      </Text>
    </View>
  );
}
