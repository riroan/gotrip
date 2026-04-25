import { useMemo, useState } from "react";
import { View, Pressable, ScrollView } from "react-native";
import { Check, Plus } from "lucide-react-native";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { Body, MonoMeta } from "@/components/Text";
import { ChecklistSheet } from "@/components/ChecklistSheet";
import type { ChecklistSheetState } from "@/components/ChecklistSheet";
import { useUpdateChecklist, type ChecklistItem } from "@/lib/trips";
import { colors, radii, withAlpha } from "@/lib/theme";

export function ChecklistTab({
  tripId,
  items,
  bottomInset,
}: {
  tripId: number;
  items: ChecklistItem[];
  bottomInset: number;
}) {
  const [sheet, setSheet] = useState<ChecklistSheetState | null>(null);
  const updateMut = useUpdateChecklist(tripId);

  const total = items.length;
  const done = useMemo(() => items.filter((c) => c.done).length, [items]);
  const progressRatio = total === 0 ? 0 : done / total;

  if (total === 0) {
    return (
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
        <EmptyState
          title="출발 전 체크리스트를 시작해"
          description={"여권, 환전, 짐 등 떠오르는 것부터."}
          action={
            <Button onPress={() => setSheet({ kind: "create" })}>
              <Plus size={16} color={colors.app} />
              <Body style={{ color: colors.app, fontWeight: "600" }}>추가</Body>
            </Button>
          }
        />
        <ChecklistSheet
          tripId={tripId}
          state={sheet}
          onClose={() => setSheet(null)}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {/* 상단 진행률 영역 */}
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MonoMeta style={{ color: colors.text }}>
              {done} / {total} 완료
            </MonoMeta>
            {done === total && (
              <Check size={14} color={colors.cyan} strokeWidth={2.5} />
            )}
          </View>
          <Pressable
            onPress={() => setSheet({ kind: "create" })}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            hitSlop={8}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: radii.pill,
                borderWidth: 1,
                borderColor: colors.cyan,
                backgroundColor: withAlpha(colors.cyan, 0.18),
              }}
            >
              <Plus size={14} color={colors.cyan} />
              <MonoMeta style={{ color: colors.cyan }}>추가</MonoMeta>
            </View>
          </Pressable>
        </View>
        <View
          style={{
            height: 2,
            borderRadius: 1,
            backgroundColor: withAlpha(colors.cyan, 0.3),
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${progressRatio * 100}%`,
              height: "100%",
              backgroundColor: colors.cyan,
            }}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: bottomInset + 24,
          gap: 8,
        }}
      >
        {items.map((item) => (
          <ChecklistRow
            key={item.id}
            item={item}
            onToggle={() =>
              updateMut.mutate({ id: item.id, done: !item.done })
            }
            onLongPress={() => setSheet({ kind: "edit", item })}
          />
        ))}
      </ScrollView>

      <ChecklistSheet
        tripId={tripId}
        state={sheet}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

// 한 줄 — 좌측 체크박스 + 텍스트. 탭=토글, 길게 누르기=편집.
function ChecklistRow({
  item,
  onToggle,
  onLongPress,
}: {
  item: ChecklistItem;
  onToggle: () => void;
  onLongPress: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderRadius: radii.md,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: radii.sm,
            borderWidth: 1.5,
            borderColor: item.done ? colors.cyan : colors.line2,
            backgroundColor: item.done ? colors.cyan : "transparent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {item.done && <Check size={14} color={colors.app} strokeWidth={3} />}
        </View>
        <Body
          style={{
            flex: 1,
            color: item.done ? colors.text3 : colors.text,
            textDecorationLine: item.done ? "line-through" : "none",
          }}
        >
          {item.text}
        </Body>
      </View>
    </Pressable>
  );
}
