import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useMemo, useRef, useState } from "react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSharedValue } from "react-native-reanimated";
import { ChevronLeft, Edit3 } from "lucide-react-native";
import { IconButton } from "@/components/IconButton";
import { DayBox } from "@/components/DayBox";
import { PlaceSheet } from "@/components/PlaceSheet";
import { DayItemSheet } from "@/components/DayItemSheet";
import { DragPreview } from "@/components/DragPreview";
import {
  useTripDetail,
  useLayoutMutation,
  buildLayoutWithMovedItem,
  type TripPlace,
  type TripDayItem,
  type TripLayout,
  type DayItemLayout,
} from "@/lib/trips";
import {
  computeDropTarget,
  type ItemBound,
  type DayBound,
  type DragState,
} from "@/lib/drag";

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

  // ─── cross-list drag state ─────────────────────────
  const [drag, setDrag] = useState<DragState | null>(null);
  const fingerY = useSharedValue(0);
  const itemBoundsRef = useRef(new Map<number, ItemBound>());
  const dayBoundsRef = useRef(new Map<number, DayBound>());

  const registerItemBounds = (id: number, b: ItemBound | null) => {
    if (b) itemBoundsRef.current.set(id, b);
    else itemBoundsRef.current.delete(id);
  };
  const registerDayBounds = (id: number, b: DayBound | null) => {
    if (b) dayBoundsRef.current.set(id, b);
    else dayBoundsRef.current.delete(id);
  };

  const beginDrag = (info: DragState, startY: number) => {
    setDrag(info);
    fingerY.value = startY;
  };
  const updateFinger = (y: number) => {
    fingerY.value = y;
  };
  const endDrag = (endY: number) => {
    const cur = drag;
    setDrag(null);
    if (!cur || !trip) return;
    const target = computeDropTarget(
      endY,
      itemBoundsRef.current,
      dayBoundsRef.current,
    );
    if (!target) return;
    // 같은 위치면 no-op
    if (
      target.dayId === cur.fromDayId &&
      (target.idx === cur.fromIdx || target.idx === cur.fromIdx + 1)
    ) {
      return;
    }
    const layout = buildLayoutWithMovedItem(
      trip,
      cur.itemId,
      target.dayId,
      // 같은 Day 안에서 뒤로 이동 시 idx 보정 (출발지 빼면서 idx 가 1 줄어듦)
      target.dayId === cur.fromDayId && target.idx > cur.fromIdx
        ? target.idx - 1
        : target.idx,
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
        <ScrollView
          // scrollEnabled 동적 토글은 ScrollView 재렌더 → 자식 gesture mid-action
          // cancel 유발해 제거. 드래그 중 사용자가 스크롤하면 좌표 stale 되지만
          // 그건 트레이드오프.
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
              registerItemBounds={registerItemBounds}
              registerDayBounds={registerDayBounds}
              onBeginDrag={beginDrag}
              onUpdateFinger={updateFinger}
              onEndDrag={endDrag}
              draggingItemId={drag?.itemId ?? null}
            />
          ))}
        </ScrollView>
      )}

      {/* 드래그 중 floating 프리뷰 */}
      <DragPreview
        fingerY={fingerY}
        visible={!!drag}
        placeName={drag?.placeName ?? ""}
        category={drag?.category ?? null}
      />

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
