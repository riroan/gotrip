import { View, Text } from "react-native";

// 빈 상태 — bento 박스에 3-dot stack + 카피 + (선택) action.
type Props = {
  title: string;
  description?: string;
  action?: React.ReactNode;
};

export function EmptyState({ title, description, action }: Props) {
  return (
    <View className="items-center" style={{ paddingTop: 48 }}>
      <View
        className="rounded-xl border border-line bg-surface mb-6"
        style={{
          padding: 18,
          gap: 6,
          alignItems: "center",
        }}
      >
        <View className="rounded-full bg-cyan" style={{ width: 12, height: 12 }} />
        <View
          className="rounded-full bg-violet"
          style={{ width: 12, height: 12 }}
        />
        <View
          className="rounded-full bg-amber"
          style={{ width: 12, height: 12 }}
        />
      </View>
      <Text
        className="text-text font-bold text-heading text-center"
        style={{ marginBottom: 10, letterSpacing: -0.3 }}
      >
        {title}
      </Text>
      {description && (
        <Text
          className="text-text-3 text-body-s text-center leading-relaxed"
          style={{ marginBottom: 24, paddingHorizontal: 16 }}
        >
          {description}
        </Text>
      )}
      {action}
    </View>
  );
}
