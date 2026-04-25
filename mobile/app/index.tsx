import { View, ActivityIndicator } from "react-native";
import { Redirect } from "expo-router";
import { useSession } from "@/lib/auth";
import { colors } from "@/lib/theme";

// 루트 — 토큰 있으면 (app) 홈, 없으면 /login 으로.
// 토큰 조회 동안은 spinner.
export default function RootIndex() {
  const session = useSession();

  if (session.isLoading) {
    return (
      <View className="flex-1 bg-app items-center justify-center">
        <ActivityIndicator color={colors.cyan} />
      </View>
    );
  }

  return session.data?.hasToken ? (
    <Redirect href="/(app)" />
  ) : (
    <Redirect href="/login" />
  );
}
