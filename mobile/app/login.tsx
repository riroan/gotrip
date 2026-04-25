import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useState } from "react";
import { useRouter, Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { Input, Label } from "@/components/Input";
import { useLogin, useSession, ApiError } from "@/lib/auth";

// 로그인 화면 — 웹 app/login/page.tsx + login-form.tsx 의 RN 포트.
// 이미 토큰이 있으면 (app) 으로 redirect.
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const session = useSession();
  const login = useLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  if (session.data?.hasToken) return <Redirect href="/(app)" />;

  async function onSubmit() {
    setErrorText(null);
    try {
      await login.mutateAsync({ email: email.trim(), password });
      router.replace("/(app)");
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : "네트워크 오류 — 잠시 후 다시 시도해줘.";
      setErrorText(msg);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-app"
    >
      {/* ambient glow — 웹 login/page.tsx 의 cyan/violet/amber 4% blur. RN 은 blur 비싸서 단색 라운드 도형으로 살짝 톤만. */}
      <View
        pointerEvents="none"
        className="absolute inset-0 overflow-hidden"
      >
        <View
          className="absolute rounded-full bg-cyan"
          style={{
            top: -120,
            left: -80,
            width: 280,
            height: 280,
            opacity: 0.04,
          }}
        />
        <View
          className="absolute rounded-full bg-violet"
          style={{
            top: 160,
            right: -100,
            width: 260,
            height: 260,
            opacity: 0.04,
          }}
        />
        <View
          className="absolute rounded-full bg-amber"
          style={{
            bottom: -80,
            left: 80,
            width: 220,
            height: 220,
            opacity: 0.03,
          }}
        />
      </View>

      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 32,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-1 max-w-sm w-full mx-auto justify-center">
          <View className="mb-8">
            <BrandMark size="md" />
          </View>

          <Text className="text-text font-bold text-display leading-tight tracking-tighter">
            여행을{"\n"}여기에 모아.
          </Text>
          <Text className="text-text-3 text-body-s mt-3 mb-10 leading-relaxed">
            계획 단계에 집중한 혼자 쓰는 플래너. 로그인해서 시작.
          </Text>

          <View style={{ gap: 12 }}>
            <View>
              <Label>이메일</Label>
              <Input
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                inputMode="email"
                placeholder="you@example.com"
                returnKeyType="next"
              />
            </View>
            <View>
              <Label>비밀번호</Label>
              <Input
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="current-password"
                returnKeyType="go"
                onSubmitEditing={onSubmit}
              />
            </View>

            {errorText && (
              <Text className="text-danger text-body-s">{errorText}</Text>
            )}

            <Button
              size="lg"
              full
              loading={login.isPending}
              disabled={!email.trim() || !password}
              onPress={onSubmit}
            >
              로그인
            </Button>
          </View>
        </View>

        <Text
          className="text-text-4 text-micro uppercase tracking-widest font-mono text-center"
          style={{ marginTop: 32 }}
        >
          v1.0 · 1인 전용
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
