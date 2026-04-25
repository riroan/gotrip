import { Stack, Redirect } from "expo-router";
import { View, ActivityIndicator } from "react-native";
import { useSession } from "@/lib/auth";
import { colors } from "@/lib/theme";

// 인증된 라우트 그룹 — 토큰 없으면 /login 으로.
export default function AppLayout() {
  const session = useSession();

  if (session.isLoading) {
    return (
      <View className="flex-1 bg-app items-center justify-center">
        <ActivityIndicator color={colors.cyan} />
      </View>
    );
  }

  if (!session.data?.hasToken) return <Redirect href="/login" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.app },
      }}
    />
  );
}
