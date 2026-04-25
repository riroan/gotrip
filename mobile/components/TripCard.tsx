import { View, Text, Pressable, Alert } from "react-native";
import { useDeleteTrip, type TripSummary } from "@/lib/trips";
import { SwipeRow } from "@/components/SwipeRow";

// 웹 app/(app)/trips/trip-card.tsx 의 RN 포트.
// 좌측 컬러 바 + 제목 + 날짜 / 타임존 / 장소 수.
// SwipeRow 로 감싸 좌swipe → 빨간 trash → confirm Alert → 트립 삭제.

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
  const deleteMut = useDeleteTrip();

  const onDelete = () => {
    Alert.alert(
      "이 여행을 삭제할까?",
      "Day · DayItem · Place 전부 사라져. 되돌릴 수 없음.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: () => deleteMut.mutate(trip.id),
        },
      ],
    );
  };

  return (
    <SwipeRow onDelete={onDelete} radius={16}>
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
            // 내부 borderRadius 제거 — SwipeRow 의 outer mask 가 둥근 모양 처리.
            // foreground 가 자체 라운드 가지면 swipe 열렸을 때 우측 코너로 빨간 배경 비침.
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
                  letterSpacing: -0.4, // tracking-tight (-0.025em × 17 ≈ -0.425)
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
                style={{
                  color: "#8a93a8",
                  fontFamily: "GeistMono",
                  fontSize: 12,
                }}
              >
                {fmt(trip.startDate)} – {fmt(trip.endDate)}
              </Text>
              <Text style={{ color: "#525c73", fontSize: 12 }}>·</Text>
              <Text style={{ color: "#8a93a8", fontSize: 12 }}>
                {trip.timezone.replace("Asia/", "")}
              </Text>
              <Text style={{ color: "#525c73", fontSize: 12 }}>·</Text>
              <Text
                style={{
                  color: "#8a93a8",
                  fontFamily: "GeistMono",
                  fontSize: 12,
                }}
              >
                장소 {trip.placesCount}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
    </SwipeRow>
  );
}
