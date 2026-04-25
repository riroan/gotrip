import { useState } from "react";
import { View, Pressable, ScrollView } from "react-native";
import { Plane, Hotel, Train, Plus } from "lucide-react-native";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { Body, BodyS, MonoMeta } from "@/components/Text";
import { BookingSheet } from "@/components/BookingSheet";
import type { BookingSheetState } from "@/components/BookingSheet";
import type { Booking } from "@/lib/trips";
import { colors, radii, withAlpha } from "@/lib/theme";

function kindMeta(kind: string) {
  if (kind === "flight") return { Icon: Plane, color: colors.cyan, label: "항공" };
  if (kind === "stay") return { Icon: Hotel, color: colors.violet, label: "숙소" };
  return { Icon: Train, color: colors.amber, label: "교통" };
}

// "M.D HH:mm" — Trip 의 timezone 미적용 (사용자 디바이스 시간 기준).
function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${m}.${day} ${h}:${min}`;
}

export function BookingTab({
  tripId,
  bookings,
  bottomInset,
}: {
  tripId: number;
  bookings: Booking[];
  bottomInset: number;
}) {
  const [sheet, setSheet] = useState<BookingSheetState | null>(null);

  if (bookings.length === 0) {
    return (
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
        <EmptyState
          title="아직 예약이 없어"
          description={"항공편이나 숙소를 추가하면 여기 모여."}
          action={
            <Button onPress={() => setSheet({ kind: "create" })}>
              <Plus size={16} color={colors.app} />
              <Body style={{ color: colors.app, fontWeight: "600" }}>추가</Body>
            </Button>
          }
        />
        <BookingSheet
          tripId={tripId}
          state={sheet}
          onClose={() => setSheet(null)}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {/* 상단 — 추가 버튼만 */}
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <MonoMeta style={{ color: colors.text3 }}>
          {bookings.length} ITEMS
        </MonoMeta>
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

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: bottomInset + 24,
          gap: 10,
        }}
      >
        {bookings.map((b) => (
          <BookingRow
            key={b.id}
            booking={b}
            onPress={() => setSheet({ kind: "edit", item: b })}
          />
        ))}
      </ScrollView>

      <BookingSheet
        tripId={tripId}
        state={sheet}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function BookingRow({
  booking,
  onPress,
}: {
  booking: Booking;
  onPress: () => void;
}) {
  const { Icon, color, label } = kindMeta(booking.kind);
  const startStr = fmtDateTime(booking.startAt);
  const endStr = booking.endAt ? fmtDateTime(booking.endAt) : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <View
        style={{
          flexDirection: "row",
          gap: 12,
          padding: 14,
          borderRadius: radii.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        {/* 아이콘 박스 */}
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: radii.md,
            backgroundColor: withAlpha(color, 0.18),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon size={18} color={color} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          {/* 시간 (mono, 큰 글씨) */}
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <MonoMeta
              style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}
            >
              {startStr}
            </MonoMeta>
            {endStr && (
              <>
                <MonoMeta style={{ color: colors.text4 }}>→</MonoMeta>
                <MonoMeta
                  style={{ color: colors.text2, fontSize: 13 }}
                >
                  {endStr}
                </MonoMeta>
              </>
            )}
            <View style={{ flex: 1 }} />
            <MonoMeta style={{ color, fontSize: 10 }}>{label}</MonoMeta>
          </View>
          {/* 제목 */}
          <Body style={{ color: colors.text, fontWeight: "600" }}>
            {booking.title}
          </Body>
          {/* 코드 / 위치 (있을 때만) */}
          {(booking.code || booking.location) && (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              {booking.code && (
                <MonoMeta style={{ color: colors.text3 }}>
                  {booking.code}
                </MonoMeta>
              )}
              {booking.code && booking.location && (
                <MonoMeta style={{ color: colors.text4 }}>·</MonoMeta>
              )}
              {booking.location && (
                <BodyS style={{ color: colors.text3, flex: 1 }} numberOfLines={1}>
                  {booking.location}
                </BodyS>
              )}
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
