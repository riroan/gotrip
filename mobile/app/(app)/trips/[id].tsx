import {
  View,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSharedValue } from "react-native-reanimated";
import { ChevronLeft } from "lucide-react-native";
import { IconButton } from "@/components/IconButton";
import { DayBox } from "@/components/DayBox";
import { PlaceSheet } from "@/components/PlaceSheet";
import { DayItemSheet } from "@/components/DayItemSheet";
import { DragPreview } from "@/components/DragPreview";
import { TripMap } from "@/components/TripMap";
import { Title, MonoMeta, Eyebrow } from "@/components/Text";
import {
  useTripDetail,
  useLayoutMutation,
  buildLayoutWithMovedItem,
  type TripPlace,
  type TripDayItem,
} from "@/lib/trips";
import {
  computeDropTarget,
  measureAllItems,
  measureAllDays,
  type ItemRefInfo,
  type DragInfo,
} from "@/lib/drag";
import { fmtMd, todayDayIndex } from "@/lib/format";
import { colors } from "@/lib/theme";

type PlaceSheetState =
  | { kind: "create"; dayId: number }
  | { kind: "edit"; place: TripPlace }
  | null;

export default function TripDetail() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const tripId = Number(rawId);
  const tripQ = useTripDetail(tripId);
  const layoutMut = useLayoutMutation(tripId);
  const [tab, setTab] = useState<"plan" | "map">("plan");
  // Plan 뷰 스크롤 위치로 추적되는 active Day. 상단 맵 strip 이 이 Day 로 fit.
  const [activeDayId, setActiveDayId] = useState<number | null>(null);
  const dayPositionsRef = useRef(
    new Map<number, { y: number; h: number }>(),
  );
  const [placeSheet, setPlaceSheet] = useState<PlaceSheetState>(null);
  const [itemSheet, setItemSheet] = useState<
    { item: TripDayItem; place: TripPlace } | null
  >(null);

  const trip = tripQ.data;
  const placeById = useMemo(() => {
    const m = new Map<number, TripPlace>();
    if (trip) for (const p of trip.places) m.set(p.id, p);
    return m;
  }, [trip]);

  // ─── drag 인프라 — ref 기반, callbacks 안정화 ─────────
  const [drag, setDrag] = useState<DragInfo | null>(null);
  const fingerY = useSharedValue(0);
  const itemRefsMap = useRef(new Map<number, ItemRefInfo>());
  const dayRefsMap = useRef(new Map<number, RefObject<View | null>>());
  // 최신 drag / trip 을 closure 우회하여 읽기 위한 ref.
  const dragRef = useRef<DragInfo | null>(null);
  const tripRef = useRef(trip);
  useEffect(() => {
    tripRef.current = trip;
  });

  const registerItemRef = useCallback(
    (id: number, info: ItemRefInfo | null) => {
      if (info) itemRefsMap.current.set(id, info);
      else itemRefsMap.current.delete(id);
    },
    [],
  );
  const registerDayRef = useCallback(
    (id: number, ref: RefObject<View | null> | null) => {
      if (ref) dayRefsMap.current.set(id, ref);
      else dayRefsMap.current.delete(id);
    },
    [],
  );

  const beginDrag = useCallback(
    (info: DragInfo, startY: number) => {
      dragRef.current = info;
      setDrag(info);
      fingerY.value = startY;
    },
    [fingerY],
  );
  const updateFinger = useCallback(
    (y: number) => {
      fingerY.value = y;
    },
    [fingerY],
  );
  const endDrag = useCallback(
    async (endY: number) => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      const t = tripRef.current;
      if (!cur || !t) return;

      // Drop 시점에 fresh measureInWindow — 스크롤 후에도 정확.
      const itemBounds = await measureAllItems(itemRefsMap.current);
      const dayBounds = await measureAllDays(dayRefsMap.current);
      const target = computeDropTarget(endY, itemBounds, dayBounds);
      if (!target) return;
      if (
        target.dayId === cur.fromDayId &&
        (target.idx === cur.fromIdx || target.idx === cur.fromIdx + 1)
      ) {
        return;
      }
      const adjustedIdx =
        target.dayId === cur.fromDayId && target.idx > cur.fromIdx
          ? target.idx - 1
          : target.idx;
      const layout = buildLayoutWithMovedItem(
        t,
        cur.itemId,
        target.dayId,
        adjustedIdx,
      );
      if (layout) layoutMut.mutate(layout);
    },
    [layoutMut],
  );

  const scrollRef = useRef<ScrollView>(null);

  // 스크롤 → active Day 갱신. 가장 위에 보이는 Day (top 이 scrollY + 100 이하
  // 인 것 중 가장 아래쪽) 를 active 로.
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const scrollY = e.nativeEvent.contentOffset.y;
      const probe = scrollY + 100;
      let bestId: number | null = null;
      let bestY = -Infinity;
      for (const [id, pos] of dayPositionsRef.current) {
        if (pos.y <= probe && pos.y > bestY) {
          bestId = id;
          bestY = pos.y;
        }
      }
      setActiveDayId((prev) => (prev === bestId ? prev : bestId));
    },
    [],
  );

  if (tripQ.isLoading || !trip) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.app,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.cyan} />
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
  const onMoveItem = (
    item: TripDayItem,
    _fromDayId: number,
    toDayId: number,
  ) => {
    if (!trip) return;
    const target = trip.days.find((d) => d.id === toDayId);
    if (!target) return;
    const layout = buildLayoutWithMovedItem(
      trip,
      item.id,
      toDayId,
      target.items.length,
    );
    if (layout) layoutMut.mutate(layout);
  };

  return (
    <View
      style={{ flex: 1, backgroundColor: colors.app, paddingTop: insets.top }}
    >
      <View
        style={{
          paddingHorizontal: 12,
          paddingBottom: 12,
          borderBottomWidth: 1,
          borderColor: colors.line,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <IconButton label="뒤로" onPress={() => router.back()}>
            <ChevronLeft size={22} color={colors.text3} strokeWidth={1.75} />
          </IconButton>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Title numberOfLines={1}>{trip.title}</Title>
            <MonoMeta style={{ marginTop: 2, fontSize: 11 }}>
              {fmtMd(trip.startDate)} – {fmtMd(trip.endDate)} ·{" "}
              {trip.timezone.replace("Asia/", "")}
            </MonoMeta>
          </View>
        </View>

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
          {todayIdx >= 0 && <Stat tone="live">TODAY · D{todayIdx + 1}</Stat>}
        </View>

        {/* Plan / Map underline tab (Material style). */}
        <View
          style={{
            flexDirection: "row",
            gap: 28,
            marginTop: 16,
            borderBottomWidth: 1,
            borderColor: colors.line,
          }}
        >
          <TabPill
            label="PLAN"
            active={tab === "plan"}
            onPress={() => setTab("plan")}
          />
          <TabPill
            label="MAP"
            active={tab === "map"}
            onPress={() => setTab("map")}
          />
        </View>
      </View>

      {tab === "plan" ? (
        <>
          {/* 상단 fixed map strip — 원래 디자인 의도 (Dark Cartographer
              top_strip). 좌표 있는 장소만 핀 + Day 색 polyline. */}
          <View
            style={{
              height: 200,
              borderBottomWidth: 1,
              borderColor: colors.line,
            }}
          >
            <TripMap
              days={trip.days}
              placeById={placeById}
              onPressItem={onEditItem}
              compact
              focusedDayId={activeDayId}
            />
          </View>
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={16}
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
                tintColor={colors.cyan}
              />
            }
          >
            {trip.days.map((d, idx) => (
              <View
                key={d.id}
                onLayout={(e) => {
                  dayPositionsRef.current.set(d.id, {
                    y: e.nativeEvent.layout.y,
                    h: e.nativeEvent.layout.height,
                  });
                  // 첫 렌더 시 active 미설정이면 첫 Day 로 초기화.
                  setActiveDayId((prev) =>
                    prev == null && idx === 0 ? d.id : prev,
                  );
                }}
              >
                <DayBox
                  tripId={tripId}
                  day={d}
                  dayNumber={idx + 1}
                  isToday={idx === todayIdx}
                  placeById={placeById}
                  allDays={trip.days}
                  onAddPlace={onAddPlace}
                  onEditItem={onEditItem}
                  onEditPlace={(place) =>
                    setPlaceSheet({ kind: "edit", place })
                  }
                  onMoveItem={onMoveItem}
                  registerItemRef={registerItemRef}
                  registerDayRef={registerDayRef}
                  onBeginDrag={beginDrag}
                  onUpdateFinger={updateFinger}
                  onEndDrag={endDrag}
                />
              </View>
            ))}
          </ScrollView>
        </>
      ) : (
        <TripMap
          days={trip.days}
          placeById={placeById}
          onPressItem={onEditItem}
        />
      )}

      <DragPreview
        fingerY={fingerY}
        visible={!!drag}
        placeName={drag?.placeName ?? ""}
        category={drag?.category ?? null}
      />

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
          ? { backgroundColor: "rgba(94, 235, 219, 0.18)" }
          : {
              backgroundColor: colors.elevated,
              borderWidth: 1,
              borderColor: colors.line,
            },
      ]}
    >
      <Eyebrow style={tone === "live" ? { color: colors.cyan } : undefined}>
        {children}
      </Eyebrow>
    </View>
  );
}

function BoldNum({ children }: { children: React.ReactNode }) {
  return (
    <Eyebrow
      style={{
        color: colors.text,
        fontWeight: "700",
      }}
    >
      {children}
    </Eyebrow>
  );
}

function TabPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        {
          paddingVertical: 14,
          // active 시 cyan underline 3px, 컨테이너 borderBottom 위에 겹침.
          borderBottomWidth: 3,
          borderColor: active ? colors.cyan : "transparent",
          marginBottom: -1,
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Eyebrow
        style={{
          color: active ? colors.text : colors.text3,
          fontSize: 13,
          letterSpacing: 1.8,
        }}
      >
        {label}
      </Eyebrow>
    </Pressable>
  );
}
