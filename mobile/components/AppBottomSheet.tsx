import {
  Modal,
  Pressable,
  View,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radii } from "@/lib/theme";

// Modal + KeyboardAvoidingView 기반 — @gorhom/bottom-sheet 의 reanimated
// worklet 이 한국어 IME 의 자모 결합을 깨뜨리는 이슈 회피.

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function AppBottomSheet({ visible, onClose, children }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1 }}>
        {/* backdrop — Modal 전체 덮음. */}
        <Pressable
          onPress={onClose}
          style={[
            StyleSheet.absoluteFillObject,
            { backgroundColor: colors.backdrop },
          ]}
        />

        {/* KAV: 모달 영역 전체 차지 + 자식은 하단 정렬. 키보드 올라오면
            paddingBottom 추가되어 sheet 가 위로 밀려 올라감. pointerEvents=
            "box-none" 으로 빈 영역 탭은 backdrop 으로 패스. */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1, justifyContent: "flex-end" }}
          pointerEvents="box-none"
        >
          <View
            pointerEvents="auto"
            style={{
              backgroundColor: colors.overlay,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              paddingTop: 8,
              maxHeight: "90%",
            }}
          >
            {/* handle bar — 탭 시 닫기 (시각적/접근성 affordance). */}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="시트 닫기"
              hitSlop={12}
              style={{
                alignSelf: "center",
                paddingVertical: 4,
                marginBottom: 4,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.line2,
                }}
              />
            </Pressable>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingTop: 8,
                paddingBottom: insets.bottom + 24,
                gap: 18,
              }}
            >
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
