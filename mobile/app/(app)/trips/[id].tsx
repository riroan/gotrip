import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useMemo, useState } from "react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DraxProvider } from "react-native-drax";
import { ChevronLeft, Edit3 } from "lucide-react-native";
import { IconButton } from "@/components/IconButton";
import { DayBox } from "@/components/DayBox";
import { PlaceSheet } from "@/components/PlaceSheet";
import { DayItemSheet } from "@/components/DayItemSheet";
import {
  useTripDetail,
  useLayoutMutation,
  buildLayoutWithMovedItem,
  type TripPlace,
  type TripDayItem,
  type TripLayout,
  type DayItemLayout,
} from "@/lib/trips";

type PlaceSheetState =
  | { kind: "create"; dayId: number }
  | { kind: "edit"; place: TripPlace }
  | null;

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function fmt(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// 오늘이 어느 Day 인지 (timezone 기준).
function todayDayIndex(
  days: { date: string }[],
  timezone: string,
): number {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const local = fmt.format(new Date());
    for (let i = 0; i < days.length; i++) {
      if (days[i].date.slice(0, 10) === local) return i;
    }
    return -1;
  } catch {
    return -1;
  }
}

// 트립 상세 — 헤더 + stats + Day 박스 리스트.
// Phase 6.1: 읽기 + add place / edit timing 트리거 (sheet 는 6.2/6.3 에서).
export default function TripDetail() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const tripId = Number(rawId);
  const tripQ = useTripDetail(tripId);
  const layoutMut = useLayoutMutation(tripId);
  const [tab] = useState<"plan" | "map">("plan");
  const [placeSheet, setPlaceSheet] = useState<PlaceSheetState>(null);
  const [itemSheet, setItemSheet] = useState<
    { item: TripDayItem; place: TripPlace } | null
  >(null);

  // 출발 위치 찾기 헬퍼.
  const findFrom = (itemId: number) => {
    if (!trip) return null;
    for (const d of trip.days) {
      const idx = d.items.findIndex((it) => it.id === itemId);
      if (idx >= 0) return { fromDayId: d.id, fromIdx: idx };
    }
    return null;
  };

  // Day box 영역 (item 외 빈 공간) 으로 drop — 끝에 append.
  // 같은 Day 면 reorder 시도지만 빈 공간이라 위치 모름 → 끝으로.
  const onDropToDay = (itemId: number, toDayId: number) => {
    if (!trip) return;
    const from = findFrom(itemId);
    if (!from) return;
    const target = trip.days.find((d) => d.id === toDayId);
    if (!target) return;
    // 같은 Day 의 마지막이면 변화 없음.
    if (from.fromDayId === toDayId && from.fromIdx === target.items.length - 1)
      return;
    // 같은 Day 면 끝으로 보내는 idx = items.length - 1 (자신 제외 후 길이).
    const toIdx =
      from.fromDayId === toDayId
        ? target.items.length - 1
        : target.items.length;
    const layout = buildLayoutWithMovedItem(trip, itemId, toDayId, toIdx);
    if (layout) layoutMut.mutate(layout);
  };

  // 특정 item 위에 drop → 일반은 "그 앞에 insert". 단 마지막 item 위면 "끝으로".
  // 같은 Day forward 이동 시 idx 보정 (자신 제거 후 array 가 한 칸 줄어듦).
  const onDropOnItem = (
    draggedItemId: number,
    targetDayId: number,
    targetIdx: number,
  ) => {
    if (!trip) return;
    const from = findFrom(draggedItemId);
    if (!from) return;
    const targetDay = trip.days.find((d) => d.id === targetDayId);
    if (!targetDay) return;

    // 마지막 item 위 drop = 끝으로. 그 외는 그 자리 앞에 insert.
    const isLast = targetIdx === targetDay.items.length - 1;
    const resolvedIdx = isLast ? targetDay.items.length : targetIdx;

    // 같은 Day forward 이동: 자신 제거 후 idx 가 1 줄어드므로 -1 보정.
    const adjustedIdx =
      from.fromDayId === targetDayId && from.fromIdx < resolvedIdx
        ? resolvedIdx - 1
        : resolvedIdx;

    // 같은 자리 (no-op)
    if (from.fromDayId === targetDayId && from.fromIdx === adjustedIdx) return;

    const layout = buildLayoutWithMovedItem(
      trip,
      draggedItemId,
      targetDayId,
      adjustedIdx,
    );
    if (layout) layoutMut.mutate(layout);
  };

  const trip = tripQ.data;
  const placeById = useMemo(() => {
    const m = new Map<number, TripPlace>();
    if (trip) for (const p of trip.places) m.set(p.id, p);
    return m;
  }, [trip]);

  if (tripQ.isLoading || !trip) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#0a111e",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color="#5eebdb" />
      </View>
    );
  }

  const totalPlaces = trip.places.length;
  const todayIdx = todayDayIndex(trip.days, trip.timezone);

  const onAddPlace = (dayId: number) => {
    setPlaceSheet({ kind: "create", dayId });
  };
  const onEditItem = (item: TripDayItem, place: TripPlace) => {
    setItemSheet({ item, place });
  };

  // Day 간 이동 — current trip 으로부터 layout 재구성, 같은 itemId 유지로 서버 재사용.
  const onMoveItem = (item: TripDayItem, fromDayId: number, toDayId: number) => {
    if (!trip) return;
    const layout: TripLayout = {
      days: trip.days.map((d) => {
        const items: DayItemLayout[] = [];
        for (const it of d.items) {
          if (d.id === fromDayId && it.id === item.id) continue; // 출발 Day 에서 제거
          items.push({
            id: it.id,
            placeId: it.placeId,
            startTime: it.startTime,
            durationMin: it.durationMin,
            memo: it.memo,
          });
        }
        if (d.id === toDayId) {
          items.push({
            id: item.id, // 같은 id → 서버 reconcile 시 row 재사용
            placeId: item.placeId,
            startTime: item.startTime,
            durationMin: item.durationMin,
            memo: item.memo,
          });
        }
        return { dayId: d.id, items };
      }),
    };
    layoutMut.mutate(layout);
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#0a111e",
        paddingTop: insets.top,
      }}
    >
      {/* 헤더 */}
      <View
        style={{
          paddingHorizontal: 12,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderColor: "#1f2a41",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <IconButton label="뒤로" onPress={() => router.back()}>
            <ChevronLeft size={22} color="#8a93a8" strokeWidth={1.75} />
          </IconButton>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 17,
                letterSpacing: -0.2,
              }}
            >
              {trip.title}
            </Text>
            <Text
              style={{
                color: "#8a93a8",
                fontFamily: "GeistMono",
                fontSize: 11,
                marginTop: 2,
              }}
            >
              {fmt(trip.startDate)} – {fmt(trip.endDate)} ·{" "}
              {trip.timezone.replace("Asia/", "")}
            </Text>
          </View>
          <IconButton label="편집" onPress={() => {}}>
            <Edit3 size={18} color="#8a93a8" strokeWidth={1.75} />
          </IconButton>
        </View>

        {/* stats — days / places / TODAY 뱃지 */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 12,
          }}
        >
          <Stat>
            <BoldNum>{trip.days.length}</BoldNum> days
          </Stat>
          <Stat>
            <BoldNum>{totalPlaces}</BoldNum> places
          </Stat>
          {todayIdx >= 0 && (
            <Stat tone="live">
              TODAY · D{todayIdx + 1}
            </Stat>
          )}
        </View>
      </View>

      {/* tab placeholder — Phase 6.4 에서 Map 추가 */}
      {tab === "plan" && (
        <DraxProvider>
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 20,
              paddingBottom: insets.bottom + 80,
              gap: 12,
            }}
            refreshControl={
              <RefreshControl
                refreshing={tripQ.isFetching && !tripQ.isLoading}
                onRefresh={() => tripQ.refetch()}
                tintColor="#5eebdb"
              />
            }
          >
            {trip.days.map((d, idx) => (
              <DayBox
                key={d.id}
                tripId={tripId}
                day={d}
                dayNumber={idx + 1}
                isToday={idx === todayIdx}
                placeById={placeById}
                allDays={trip.days}
                onAddPlace={onAddPlace}
                onEditItem={onEditItem}
                onEditPlace={(place) => setPlaceSheet({ kind: "edit", place })}
                onMoveItem={onMoveItem}
                onDropToDay={onDropToDay}
                onDropOnItem={onDropOnItem}
              />
            ))}
          </ScrollView>
        </DraxProvider>
      )}

      {/* Sheets — 항상 마운트, state 가 null 이면 dismiss. */}
      <PlaceSheet
        tripId={tripId}
        state={placeSheet}
        onClose={() => setPlaceSheet(null)}
      />
      <DayItemSheet
        tripId={tripId}
        state={itemSheet}
        onClose={() => setItemSheet(null)}
      />
    </View>
  );
}

// stats chip — elevated bg + line border, live tone 은 cyan tint.
function Stat({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: "live";
}) {
  return (
    <View
      style={[
        {
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        },
        tone === "live"
          ? {
              // cyan 18% 톤. RN 은 color-mix 미지원이라 근사값.
              backgroundColor: "rgba(94, 235, 219, 0.18)",
            }
          : {
              backgroundColor: "#1a2438",
              borderWidth: 1,
              borderColor: "#1f2a41",
            },
      ]}
    >
      <Text
        style={{
          color: tone === "live" ? "#5eebdb" : "#8a93a8",
          fontFamily: "GeistMono",
          fontSize: 11,
          letterSpacing: 1.5,
          textTransform: "uppercase",
        }}
      >
        {children}
      </Text>
    </View>
  );
}

function BoldNum({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        color: "#f4f6fa",
        fontFamily: "GeistMono",
        fontWeight: "700",
      }}
    >
      {children}
    </Text>
  );
}
