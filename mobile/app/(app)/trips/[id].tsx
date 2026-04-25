import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from "react-native";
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
} from "@/lib/trips";
import {
  computeDropTarget,
  type ItemBound,
  type DayBound,
  type DragInfo,
} from "@/lib/drag";

type PlaceSheetState =
  | { kind: "create"; dayId: number }
  | { kind: "edit"; place: TripPlace }
  | null;

type ItemRefInfo = {
  ref: RefObject<View | null>;
  dayId: number;
  idx: number;
};

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function fmt(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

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

// 모든 ref 를 measureInWindow 로 fresh 측정. 스크롤 변화 후에도 정확.
async function measureAllItems(
  itemRefs: Map<number, ItemRefInfo>,
): Promise<Map<number, ItemBound>> {
  const map = new Map<number, ItemBound>();
  await Promise.all(
    Array.from(itemRefs.entries()).map(
      ([id, info]) =>
        new Promise<void>((resolve) => {
          if (!info.ref.current) {
            resolve();
            return;
          }
          info.ref.current.measureInWindow((_, y, __, h) => {
            map.set(id, {
              dayId: info.dayId,
              idx: info.idx,
              top: y,
              bottom: y + h,
            });
            resolve();
          });
        }),
    ),
  );
  return map;
}
async function measureAllDays(
  dayRefs: Map<number, RefObject<View | null>>,
): Promise<Map<number, DayBound>> {
  const map = new Map<number, DayBound>();
  await Promise.all(
    Array.from(dayRefs.entries()).map(
      ([id, ref]) =>
        new Promise<void>((resolve) => {
          if (!ref.current) {
            resolve();
            return;
          }
          ref.current.measureInWindow((_, y, __, h) => {
            map.set(id, { boxTop: y, boxBottom: y + h });
            resolve();
          });
        }),
    ),
  );
  return map;
}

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

  // ─── auto-scroll: 드래그 중 손가락이 화면 위/아래 80px 영역에 들어가면 자동 스크롤
  const scrollRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  useEffect(() => {
    if (!drag) return;
    const screenH = Dimensions.get("window").height;
    const id = setInterval(() => {
      const y = fingerY.value;
      if (y < insets.top + 80) {
        scrollOffsetRef.current = Math.max(0, scrollOffsetRef.current - 8);
        scrollRef.current?.scrollTo({
          y: scrollOffsetRef.current,
          animated: false,
        });
      } else if (y > screenH - 80) {
        scrollOffsetRef.current += 8;
        scrollRef.current?.scrollTo({
          y: scrollOffsetRef.current,
          animated: false,
        });
      }
    }, 16);
    return () => clearInterval(id);
  }, [drag, fingerY, insets.top]);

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
  const onMoveItem = (
    item: TripDayItem,
    fromDayId: number,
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
      style={{ flex: 1, backgroundColor: "#0a111e", paddingTop: insets.top }}
    >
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
            <Stat tone="live">TODAY · D{todayIdx + 1}</Stat>
          )}
        </View>
      </View>

      {tab === "plan" && (
        <ScrollView
          ref={scrollRef}
          // 스크롤 항상 활성 — drop 시 fresh measureInWindow 로 정확. 토글 불필요.
          onScroll={(e) => {
            scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
          }}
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
              registerItemRef={registerItemRef}
              registerDayRef={registerDayRef}
              onBeginDrag={beginDrag}
              onUpdateFinger={updateFinger}
              onEndDrag={endDrag}
              draggingItemId={drag?.itemId ?? null}
            />
          ))}
        </ScrollView>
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
