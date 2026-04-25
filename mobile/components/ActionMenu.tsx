import {
  Modal,
  Pressable,
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ComponentType } from "react";
import { Body, Eyebrow, MonoMeta } from "@/components/Text";
import { colors, radii } from "@/lib/theme";

export type ActionItem = {
  key: string;
  label: string;
  icon?: ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  destructive?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  // 헤더 윗줄 (mono eyebrow). 예: "ACTIONS"
  eyebrow?: string;
  // 헤더 굵은 줄. 예: 장소 이름.
  title?: string;
  items: ActionItem[];
};

// iOS ActionSheetIOS 대체 — 앱 톤(다크/모노) 에 맞춘 풀폭 bottom sheet.
// AppBottomSheet 과 동일 패턴 (Modal + KAV + 단일 풀폭 시트) — newArch 에서
// 형제 시트 두 개의 layout 이 망가지던 이슈 회피.
export function ActionMenu({
  visible,
  onClose,
  eyebrow,
  title,
  items,
}: Props) {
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
        <Pressable
          onPress={onClose}
          style={[
            StyleSheet.absoluteFillObject,
            { backgroundColor: colors.backdrop },
          ]}
        />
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
              paddingBottom: insets.bottom + 8,
            }}
          >
            {/* handle bar — 탭 시 닫기. */}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="메뉴 닫기"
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
            {(eyebrow || title) && (
              <View
                style={{
                  paddingHorizontal: 20,
                  paddingTop: 6,
                  paddingBottom: 14,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.line2,
                  alignItems: "center",
                }}
              >
                {eyebrow && (
                  <Eyebrow style={{ color: colors.text3, fontSize: 10 }}>
                    {eyebrow}
                  </Eyebrow>
                )}
                {title && (
                  <Body
                    numberOfLines={1}
                    style={{
                      color: colors.text,
                      fontWeight: "600",
                      fontSize: 14,
                      marginTop: 4,
                    }}
                  >
                    {title}
                  </Body>
                )}
              </View>
            )}
            {items.map((it, i) => {
              const Icon = it.icon;
              const tint = it.destructive ? colors.destructive : colors.text;
              return (
                <Pressable
                  key={it.key}
                  onPress={() => {
                    onClose();
                    setTimeout(() => it.onPress(), 60);
                  }}
                  style={({ pressed }) => [
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: 20,
                      paddingVertical: 16,
                      borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: colors.line,
                    },
                    pressed && { backgroundColor: colors.elevated },
                  ]}
                >
                  {Icon && (
                    <View style={{ width: 20, marginRight: 14 }}>
                      <Icon size={18} color={tint} strokeWidth={1.75} />
                    </View>
                  )}
                  <Body
                    style={{
                      color: tint,
                      fontWeight: it.destructive ? "600" : "500",
                      fontSize: 15,
                    }}
                  >
                    {it.label}
                  </Body>
                </Pressable>
              );
            })}
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                {
                  paddingVertical: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  borderTopWidth: 6,
                  borderTopColor: colors.app,
                },
                pressed && { opacity: 0.6 },
              ]}
            >
              <MonoMeta style={{ color: colors.text3, fontSize: 12 }}>
                취소
              </MonoMeta>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
