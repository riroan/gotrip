import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import {
  useFonts,
  Geist_400Regular,
  Geist_500Medium,
  Geist_700Bold,
  Geist_800ExtraBold,
} from "@expo-google-fonts/geist";
import {
  GeistMono_400Regular,
  GeistMono_500Medium,
  GeistMono_700Bold,
} from "@expo-google-fonts/geist-mono";
import * as SplashScreen from "expo-splash-screen";
import { useState, useEffect } from "react";
import "react-native-reanimated";
import "../global.css";
import { colors } from "@/lib/theme";

// 폰트 로드 끝날 때까지 splash 유지.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());

  // Geist + Geist Mono — iOS 의 fontWeight 매칭이 확실히 동작하도록 dash 네이밍으로 등록.
  // fontFamily: "Geist" + fontWeight: "700" → iOS 가 "Geist-Bold" 자동 선택.
  const [fontsLoaded] = useFonts({
    Geist: Geist_400Regular,
    "Geist-Medium": Geist_500Medium,
    "Geist-Bold": Geist_700Bold,
    "Geist-ExtraBold": Geist_800ExtraBold,
    GeistMono: GeistMono_400Regular,
    "GeistMono-Medium": GeistMono_500Medium,
    "GeistMono-Bold": GeistMono_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <BottomSheetModalProvider>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.app },
              }}
            />
            <StatusBar style="light" />
          </BottomSheetModalProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
