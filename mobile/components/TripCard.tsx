import { View, Text, Pressable } from "react-native";
import type { TripSummary } from "@/lib/trips";

// 웹 app/(app)/trips/trip-card.tsx 의 RN 포트.
// 좌측 1px 컬러 바 (cover color) + 제목 + 날짜 / 타임존 / 장소 수.
// 레이아웃은 Pressable 안의 View 로 분리 — Pressable 의 style 함수형과
// className 이 일부 환경에서 안 합쳐지는 케이스 방지.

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
      style={({ pressed }) => [
        pressed && { transform: [{ scale: 0.99 }], opacity: 0.95 },
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          gap: 14,
          padding: 16,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: "#1f2a41",
          backgroundColor: "#121a2b",
        }}
      >
        <View
          style={{
            width: 4,
            alignSelf: "stretch",
            borderRadius: 9999,
            backgroundColor: bar,
          }}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 17,
                letterSpacing: -0.2,
                flex: 1,
              }}
            >
              {trip.title}
            </Text>
            <Text
              style={{
                color: "#8a93a8",
                fontFamily: "GeistMono",
                fontSize: 11,
                letterSpacing: 1.5,
                textTransform: "uppercase",
              }}
            >
              {nights}박 {days}일
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginTop: 6,
            }}
          >
            <Text
              style={{ color: "#8a93a8", fontFamily: "GeistMono", fontSize: 12 }}
            >
              {fmt(trip.startDate)} – {fmt(trip.endDate)}
            </Text>
            <Text style={{ color: "#525c73", fontSize: 12 }}>·</Text>
            <Text style={{ color: "#8a93a8", fontSize: 12 }}>
              {trip.timezone.replace("Asia/", "")}
            </Text>
            <Text style={{ color: "#525c73", fontSize: 12 }}>·</Text>
            <Text
              style={{ color: "#8a93a8", fontFamily: "GeistMono", fontSize: 12 }}
            >
              장소 {trip.placesCount}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}
