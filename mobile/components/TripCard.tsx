import { View, Pressable, Alert } from "react-native";
import { useDeleteTrip, type TripSummary } from "@/lib/trips";
import { SwipeRow } from "@/components/SwipeRow";
import { Title, Eyebrow, MonoMeta, Text } from "@/components/Text";
import { colors, radii } from "@/lib/theme";
import { fmtMd, daysBetween } from "@/lib/format";

// 좌측 컬러 바 + 제목 + 날짜 / 타임존 / 장소 수.
// SwipeRow 로 감싸 좌swipe → 빨간 trash → confirm Alert → 트립 삭제.
export function TripCard({
  trip,
  onPress,
}: {
  trip: TripSummary;
  onPress: () => void;
}) {
  const nights = daysBetween(trip.startDate, trip.endDate);
  const days = nights + 1;
  const bar = trip.coverColor ?? colors.cyan;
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
    <SwipeRow onDelete={onDelete} radius={radii.lg}>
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
            borderColor: colors.line,
            backgroundColor: colors.surface,
          }}
        >
          <View
            style={{
              width: 4,
              alignSelf: "stretch",
              borderRadius: radii.pill,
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
              <Title
                numberOfLines={1}
                style={{ letterSpacing: -0.4, flex: 1 }}
              >
                {trip.title}
              </Title>
              <Eyebrow>
                {nights}박 {days}일
              </Eyebrow>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginTop: 6,
              }}
            >
              <MonoMeta>
                {fmtMd(trip.startDate)} – {fmtMd(trip.endDate)}
              </MonoMeta>
              <Text style={{ color: colors.text4, fontSize: 12 }} preset="meta">
                ·
              </Text>
              <Text preset="meta" style={{ fontSize: 12 }}>
                {trip.timezone.replace("Asia/", "")}
              </Text>
              <Text preset="meta" style={{ color: colors.text4, fontSize: 12 }}>
                ·
              </Text>
              <MonoMeta>장소 {trip.placesCount}</MonoMeta>
            </View>
          </View>
        </View>
      </Pressable>
    </SwipeRow>
  );
}
