import { View, Text, Pressable } from "react-native";
import type { TripSummary } from "@/lib/trips";

// 웹 app/(app)/trips/trip-card.tsx 의 RN 포트.
// 좌측 1px 컬러 바 (cover color) + 제목 + 날짜 / 타임존 / 장소 수.

const weekday = ["일", "월", "화", "수", "목", "금", "토"];

function fmt(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

function daysBetween(a: string, b: string) {
  const ms = new Date(b).getTime() - new Date(a).getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

export function TripCard({
  trip,
  onPress,
}: {
  trip: TripSummary;
  onPress: () => void;
}) {
  const nights = daysBetween(trip.startDate, trip.endDate);
  const days = nights + 1;
  const bar = trip.coverColor ?? "#5eebdb";

  return (
    <Pressable
      onPress={onPress}
      className="rounded-lg border border-line bg-surface p-4 flex-row"
      style={({ pressed }) => [
        { gap: 14 },
        pressed && { transform: [{ scale: 0.99 }], opacity: 0.95 },
      ]}
    >
      <View
        className="rounded-full self-stretch"
        style={{ width: 4, backgroundColor: bar }}
      />
      <View className="flex-1 min-w-0">
        <View className="flex-row items-baseline justify-between" style={{ gap: 12 }}>
          <Text
            numberOfLines={1}
            className="text-text font-bold text-title flex-1"
            style={{ letterSpacing: -0.2 }}
          >
            {trip.title}
          </Text>
          <Text
            className="text-text-3 text-micro font-mono uppercase"
            style={{ letterSpacing: 1.5 }}
          >
            {nights}박 {days}일
          </Text>
        </View>
        <View className="flex-row items-center mt-1.5" style={{ gap: 8 }}>
          <Text className="text-text-3 text-caption font-mono">
            {fmt(trip.startDate)} – {fmt(trip.endDate)}
          </Text>
          <Text className="text-text-4 text-caption">·</Text>
          <Text className="text-text-3 text-caption">
            {trip.timezone.replace("Asia/", "")}
          </Text>
          <Text className="text-text-4 text-caption">·</Text>
          <Text className="text-text-3 text-caption font-mono">
            장소 {trip.placesCount}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
