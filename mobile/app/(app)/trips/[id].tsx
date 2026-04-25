import {
  View,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  LayoutAnimation,
  StyleSheet,
  ScrollView,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from "react-native";
import { FlatList } from "react-native-gesture-handler";
import type { ListRenderItem } from "react-native";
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
import { ChevronLeft, ChevronUp, X } from "lucide-react-native";
import { IconButton } from "@/components/IconButton";
import { DayBox } from "@/components/DayBox";
import { PlaceSheet } from "@/components/PlaceSheet";
import { DayItemSheet } from "@/components/DayItemSheet";
import { DragPreview } from "@/components/DragPreview";
import { TripMap } from "@/components/TripMap";
import { ChecklistTab } from "@/components/ChecklistTab";
import { Title, MonoMeta, Eyebrow, Body } from "@/components/Text";
import { dayAccent } from "@/lib/colors";
import {
  useTripDetail,
  useLayoutMutation,
  buildLayoutWithMovedItem,
  type TripDay,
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
import { fmtMd, todayDayIndex, dDay, type DDayState } from "@/lib/format";
import { colors, radii, withAlpha } from "@/lib/theme";

type PlaceSheetState =
  | { kind: "create"; dayId: number }
  | { kind: "edit"; place: TripPlace }
  | null;

type TripTab = "plan" | "booking" | "checklist";

const TAB_LABELS: Record<TripTab, string> = {
  plan: "일정",
  booking: "예약",
  checklist: "체크리스트",
};

export default function TripDetail() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const tripId = Number(rawId);
  const tripQ = useTripDetail(tripId);
  const layoutMut = useLayoutMutation(tripId);
  // Plan 뷰 스크롤 위치로 추적되는 active Day. 상단 맵 strip 이 이 Day 로 fit.
  const [activeDayId, setActiveDayId] = useState<number | null>(null);
  // 상단 맵 strip 접기/펼치기.
  const [mapCollapsed, setMapCollapsed] = useState(false);
  // 전체화면 지도 모드 (헤더만 남기고 그 아래 전체 = 지도 + 하단 panel).
  const [mapFullscreen, setMapFullscreen] = useState(false);
  // 전체화면에서 마커 탭으로 선택된 item — 하단 카드에 표시.
  const [mapSelected, setMapSelected] = useState<
    { item: TripDayItem; place: TripPlace } | null
  >(null);
  // 활성 탭. 'plan' = 일정 (기본), 'booking' = 예약, 'checklist' = 체크리스트.
  const [activeTab, setActiveTab] = useState<TripTab>("plan");
  // 단일 item 핀 버튼 → 지도 줌 트리거. epoch 로 같은 좌표 재요청 시도 fit.
  const [focusedCoord, setFocusedCoord] = useState<
    { lat: number; lng: number; epoch: number } | null
  >(null);
  // 각 Day wrapper 의 측정 높이 — onLayout 의 layout.y 는 CellRenderer 기준이라
  // 못 쓰지만 height 는 정상. 누적합으로 content offset 을 직접 계산.
  const dayHeightsRef = useRef(new Map<number, number>());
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

  // 스크롤 → active Day 갱신. trip.days 순서로 누적 높이 계산, probe = scrollY +
  // 100 까지 도달하기 직전 Day 가 winner. height 미측정 Day 는 0 으로 취급.
  // contentContainer paddingTop = 20, gap = 12 (FlatList 설정과 동기화).
  const PADDING_TOP = 20;
  const GAP = 12;
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const t = tripRef.current;
      if (!t) return;
      const scrollY = e.nativeEvent.contentOffset.y;
      const probe = scrollY + 100;
      let offset = PADDING_TOP;
      let bestId: number | null = t.days[0]?.id ?? null;
      for (const day of t.days) {
        if (offset > probe) break;
        bestId = day.id;
        offset += (dayHeightsRef.current.get(day.id) ?? 0) + GAP;
      }
      if (bestId == null) return;
      setActiveDayId((prev) => (prev === bestId ? prev : bestId));
    },
    [],
  );

  // 콜백/렌더러 — 모든 hook 은 early return 위에. trip 이 null 일 수 있으니
  // dependent 값들은 옵셔널 처리.
  const onAddPlace = useCallback((dayId: number) => {
    setPlaceSheet({ kind: "create", dayId });
  }, []);
  const onEditItem = useCallback((item: TripDayItem, place: TripPlace) => {
    setItemSheet({ item, place });
  }, []);
  // 행의 핀 버튼 — 좌표로 지도 fit + 접혀있으면 자동 펼침.
  const onFocusOnMap = useCallback((place: TripPlace) => {
    if (place.lat == null || place.lng == null) return;
    setMapCollapsed(false);
    setFocusedCoord({ lat: place.lat, lng: place.lng, epoch: Date.now() });
  }, []);

  const todayIdx = trip ? todayDayIndex(trip.days, trip.timezone) : -1;

  const renderDay: ListRenderItem<TripDay> = useCallback(
    ({ item: d, index: idx }) => (
      <View
        onLayout={(e) => {
          // 높이 변경 (Day 접기/펼치기, item 추가/삭제) 시마다 갱신.
          dayHeightsRef.current.set(d.id, e.nativeEvent.layout.height);
          // 첫 Day 는 즉시 active — onScroll 전에 지도 fit 되도록.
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
          onAddPlace={onAddPlace}
          onEditItem={onEditItem}
          onFocusOnMap={onFocusOnMap}
          registerItemRef={registerItemRef}
          registerDayRef={registerDayRef}
          onBeginDrag={beginDrag}
          onUpdateFinger={updateFinger}
          onEndDrag={endDrag}
        />
      </View>
    ),
    [
      tripId,
      todayIdx,
      placeById,
      onAddPlace,
      onEditItem,
      onFocusOnMap,
      registerItemRef,
      registerDayRef,
      beginDrag,
      updateFinger,
      endDrag,
    ],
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
          <DdayBadge state={dDay(trip.startDate, trip.endDate)} />
        </View>
      </View>

      {/* 탭 바 — segmented control. mapFullscreen 일 때 숨김 (immersive). */}
      {!mapFullscreen && (
        <TabBar
          active={activeTab}
          onChange={(t) => {
            setActiveTab(t);
            // 탭 변경 시 fullscreen 안전 close + 선택 해제.
            setMapFullscreen(false);
            setMapSelected(null);
          }}
        />
      )}

      {/* === 일정 탭 === */}
      <View
        style={[
          { flex: 1 },
          activeTab === "plan" ? null : { display: "none" },
        ]}
      >
      {/* 헤더 아래 영역 — 평소엔 200px strip, 전체화면 모드면 flex:1 로 채움. */}
      <View
        style={
          mapFullscreen
            ? { flex: 1 }
            : { height: mapCollapsed ? 0 : 200, overflow: "hidden" }
        }
      >
        <View style={{ flex: 1 }}>
          <TripMap
            days={trip.days}
            placeById={placeById}
            onPressItem={(item, place) => {
              if (mapFullscreen) {
                setMapSelected({ item, place });
              } else {
                onEditItem(item, place);
              }
            }}
            compact={!mapFullscreen}
            focusedDayId={activeDayId}
            focusedCoord={focusedCoord}
            onPressMap={
              mapFullscreen
                ? () => setMapSelected(null)
                : () => setMapFullscreen(true)
            }
            hideLegend={mapFullscreen}
          />
          {mapFullscreen && (
            <View style={{ position: "absolute", top: 8, right: 12 }}>
              <IconButton
                label="지도 닫기"
                onPress={() => {
                  setMapFullscreen(false);
                  setMapSelected(null);
                }}
              >
                <X size={22} color={colors.text2} strokeWidth={1.75} />
              </IconButton>
            </View>
          )}
        </View>
        {mapFullscreen && (
          <MapBottomPanel
            days={trip.days}
            activeDayId={activeDayId}
            onSelectDay={(dayId) => {
              setActiveDayId(dayId);
              setMapSelected(null);
            }}
            selected={mapSelected}
            bottomInset={insets.bottom}
          />
        )}
      </View>
      {/* Toggle — 라벨 달린 pill 탭. mono 'MAP' + chevron, 경계선 위에 떠 있음. */}
      {!mapFullscreen && (
        <View
          style={{
            height: 22,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.line2,
            backgroundColor: colors.app,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Pressable
            onPress={() => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setMapCollapsed((c) => !c);
            }}
            accessibilityRole="button"
            accessibilityLabel={mapCollapsed ? "지도 펼치기" : "지도 접기"}
            accessibilityState={{ expanded: !mapCollapsed }}
            // 시각 32×44 — hitSlop 으로 44pt 터치 타겟 보장.
            hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
            style={({ pressed }) => [
              {
                alignItems: "center",
                justifyContent: "center",
                width: 44,
                height: 32,
                borderRadius: radii.pill,
                backgroundColor: colors.elevated,
                borderWidth: 1,
                borderColor: colors.line,
              },
              pressed && { opacity: 0.6 },
            ]}
          >
            <ChevronUp
              size={20}
              color={colors.text3}
              strokeWidth={2}
              style={{
                transform: [{ rotate: mapCollapsed ? "180deg" : "0deg" }],
              }}
            />
          </Pressable>
        </View>
      )}
      {!mapFullscreen && (
      <FlatList
        data={trip.days}
        keyExtractor={(d) => String(d.id)}
        renderItem={renderDay}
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
        // 드래그 drop 시점에 모든 Day 를 fresh measureInWindow — 화면 밖 Day 도
        // ref 가 살아 있어야 측정 가능 → windowSize 넉넉히, removeClipped 끔.
        removeClippedSubviews={false}
        windowSize={11}
      />
      )}

      <DragPreview
        fingerY={fingerY}
        visible={!!drag}
        placeName={drag?.placeName ?? ""}
        category={drag?.category ?? null}
      />
      </View>
      {/* === /일정 탭 === */}

      {/* === 예약 탭 (placeholder) === */}
      <View
        style={[
          { flex: 1 },
          activeTab === "booking" ? null : { display: "none" },
        ]}
      >
        <TabPlaceholder kind="booking" insets={insets} />
      </View>

      {/* === 체크리스트 탭 === */}
      <View
        style={[
          { flex: 1 },
          activeTab === "checklist" ? null : { display: "none" },
        ]}
      >
        <ChecklistTab
          tripId={tripId}
          items={trip.checklists ?? []}
          bottomInset={insets.bottom}
        />
      </View>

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
          ? { backgroundColor: withAlpha(colors.cyan, 0.18) }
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

// 탭 바 — segmented control. 활성: cyan tint + cyan border + cyan 글씨.
// 비활성: line2 1px 보더 + text3 글씨. Day 칩에서 확립한 패턴 재사용.
function TabBar({
  active,
  onChange,
}: {
  active: TripTab;
  onChange: (t: TripTab) => void;
}) {
  const tabs: TripTab[] = ["plan", "booking", "checklist"];
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 10,
        backgroundColor: colors.app,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.line2,
      }}
    >
      {tabs.map((t) => {
        const isActive = t === active;
        return (
          <Pressable
            key={t}
            onPress={() => onChange(t)}
            accessibilityRole="button"
            accessibilityLabel={TAB_LABELS[t]}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              { flex: 1 },
              pressed && { opacity: 0.6 },
            ]}
          >
            <View
              style={{
                height: 36,
                borderRadius: radii.pill,
                borderWidth: isActive ? 1.5 : 1,
                borderColor: isActive ? colors.cyan : colors.line2,
                backgroundColor: isActive
                  ? withAlpha(colors.cyan, 0.18)
                  : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Eyebrow
                style={{
                  color: isActive ? colors.cyan : colors.text3,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                {TAB_LABELS[t]}
              </Eyebrow>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// 예약 / 체크리스트 탭 placeholder. 다음 단계에서 교체.
function TabPlaceholder({
  kind,
  insets,
}: {
  kind: "booking" | "checklist";
  insets: { bottom: number };
}) {
  const label = kind === "booking" ? "예약" : "체크리스트";
  const hint =
    kind === "booking"
      ? "곧 추가 — 항공편 / 숙소 / 교통편 카드"
      : "곧 추가 — 짐 / 출발 전 체크";
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 24,
        paddingBottom: insets.bottom + 20,
      }}
    >
      <Eyebrow style={{ color: colors.text3, marginBottom: 8 }}>
        {label}
      </Eyebrow>
      <MonoMeta
        style={{ color: colors.text4, textAlign: "center", fontSize: 11 }}
      >
        {hint}
      </MonoMeta>
    </View>
  );
}

// D-day 뱃지 — 5상태 (먼 미래 / 임박 / D-DAY / 여행 중 / 다녀옴).
// Stat 의 모양 (paddingH 8 / V 4 / radius 8) 을 따르되 색은 상태별 override.
function DdayBadge({ state }: { state: DDayState }) {
  let label: string;
  let color: string;
  let bg: string;
  let border: string | null = null;

  switch (state.kind) {
    case "far":
      label = `D-${state.days}`;
      color = colors.text3;
      bg = colors.elevated;
      border = colors.line;
      break;
    case "soon":
      label = `D-${state.days}`;
      color = colors.cyan;
      bg = withAlpha(colors.cyan, 0.18);
      break;
    case "during":
      label = `Day ${state.day} / ${state.total}`;
      color = colors.violet;
      bg = withAlpha(colors.violet, 0.2);
      break;
    case "past":
      label = `D+${state.days}`;
      color = colors.text4;
      bg = colors.elevated;
      border = colors.line;
      break;
  }

  return (
    <View
      style={[
        {
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: bg,
        },
        border ? { borderWidth: 1, borderColor: border } : null,
      ]}
    >
      <Eyebrow style={{ color, fontWeight: "700" }}>{label}</Eyebrow>
    </View>
  );
}

// 전체화면 지도 모드 하단 panel — Day 칩 row + 선택된 장소 카드.
function MapBottomPanel({
  days,
  activeDayId,
  onSelectDay,
  selected,
  bottomInset,
}: {
  days: TripDay[];
  activeDayId: number | null;
  onSelectDay: (dayId: number) => void;
  selected: { item: TripDayItem; place: TripPlace } | null;
  bottomInset: number;
}) {
  // 선택된 item 의 Day 번호 — 우측 시간 색을 Day accent 로 표시.
  // TripDayItem 에 dayId 가 없어 items 안에서 매칭 검색.
  const selectedDayIdx = selected
    ? days.findIndex((d) =>
        d.items.some((it) => it.id === selected.item.id),
      )
    : -1;
  const selectedDayAccent =
    selectedDayIdx >= 0 ? dayAccent(selectedDayIdx + 1) : colors.text3;

  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        borderTopWidth: 1,
        borderTopColor: colors.line2,
        backgroundColor: colors.app + "f2",
        paddingTop: 12,
        paddingBottom: bottomInset + 18,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 12,
          gap: 8,
          flexGrow: 1,
          justifyContent: "space-between",
        }}
      >
        {days.map((d, idx) => {
          const active = d.id === activeDayId;
          const accent = dayAccent(idx + 1);
          return (
            <Pressable
              key={d.id}
              onPress={() => onSelectDay(d.id)}
              accessibilityRole="button"
              accessibilityLabel={`Day ${idx + 1}`}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <View
                style={{
                  height: 36,
                  paddingHorizontal: 18,
                  borderRadius: radii.pill,
                  borderWidth: active ? 1.5 : 1,
                  alignItems: "center",
                  justifyContent: "center",
                  borderColor: active ? accent : colors.line2,
                  backgroundColor: active
                    ? withAlpha(accent, 0.22)
                    : "transparent",
                }}
              >
                <Eyebrow
                  style={{
                    color: active ? accent : colors.text3,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  DAY {idx + 1}
                </Eyebrow>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {selected && (
        <View
          accessibilityRole="text"
          accessibilityLabel={selected.place.name}
          style={{
            marginTop: 12,
            marginHorizontal: 12,
            padding: 12,
            borderRadius: radii.md,
            borderWidth: 1.5,
            borderColor: colors.line2,
            backgroundColor: colors.elevated,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* 중앙 — 이름, 주소, 메모. (좌측 박스 + 카테고리 라인 제거) */}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Body
              numberOfLines={1}
              style={{ fontWeight: "600", fontSize: 16 }}
            >
              {selected.place.name}
            </Body>
            {selected.place.address ? (
              <MonoMeta
                numberOfLines={1}
                style={{ color: colors.text3, marginTop: 2, fontSize: 11 }}
              >
                {selected.place.address}
              </MonoMeta>
            ) : null}
            {selected.item.memo ? (
              <MonoMeta
                numberOfLines={1}
                style={{ color: colors.text3, marginTop: 4, fontSize: 11 }}
              >
                💬 {selected.item.memo}
              </MonoMeta>
            ) : selected.place.notes ? (
              <MonoMeta
                numberOfLines={1}
                style={{ color: colors.text3, marginTop: 4, fontSize: 11 }}
              >
                {selected.place.notes}
              </MonoMeta>
            ) : null}
          </View>

          {/* 우측 — 시간/소요 + chevron. 시간이 없으면 chevron 만. */}
          <View style={{ alignItems: "flex-end", gap: 4, minWidth: 40 }}>
            {selected.item.startTime ? (
              <MonoMeta
                style={{
                  color: selectedDayAccent,
                  fontSize: 13,
                  fontWeight: "700",
                }}
              >
                {selected.item.startTime}
              </MonoMeta>
            ) : null}
            {selected.item.durationMin ? (
              <MonoMeta style={{ color: colors.text4, fontSize: 10 }}>
                {selected.item.durationMin}분
              </MonoMeta>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}

