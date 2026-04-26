import {
  View,
  Pressable,
  Alert,
  Platform,
  LayoutAnimation,
  UIManager,
} from "react-native";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Plus,
  FileText,
  GripVertical,
  ChevronDown,
  MapPin,
} from "lucide-react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import {
  useDeletePlace,
  type TripDay,
  type TripPlace,
  type TripDayItem,
} from "@/lib/trips";
import { SwipeRow } from "@/components/SwipeRow";
import { Body, BodyS, Eyebrow, MetaSm, MonoMeta, Text } from "@/components/Text";
import { colors, fonts, radii, strokeWidths } from "@/lib/theme";
import { dayAccent, tintedSurface } from "@/lib/colors";
import { fmtMd } from "@/lib/format";
import type { DragInfo, ItemRefInfo } from "@/lib/drag";

// Android: LayoutAnimation 활성화 명시.
if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type Props = {
  tripId: number;
  day: TripDay;
  dayNumber: number;
  isToday: boolean;
  placeById: Map<number, TripPlace>;
  onAddPlace: (dayId: number) => void;
  onEditItem: (item: TripDayItem, place: TripPlace) => void;
  // 행 우측 핀 버튼 — 좌표 있는 item 만 활성, 지도 줌.
  onFocusOnMap: (place: TripPlace) => void;
  // drag 인프라 — ref 등록만, 좌표는 drop 시점에 fresh measure.
  registerItemRef: (id: number, info: ItemRefInfo | null) => void;
  registerDayRef: (id: number, ref: RefObject<View | null> | null) => void;
  onBeginDrag: (info: DragInfo, startY: number) => void;
  onUpdateFinger: (y: number) => void;
  onEndDrag: (endY: number) => void;
};

export const DayBox = memo(function DayBox({
  tripId,
  day,
  dayNumber,
  isToday,
  placeById,
  onAddPlace,
  onEditItem,
  onFocusOnMap,
  registerItemRef,
  registerDayRef,
  onBeginDrag,
  onUpdateFinger,
  onEndDrag,
}: Props) {
  const accent = dayAccent(dayNumber);
  const [collapsed, setCollapsed] = useState(false);
  const boxRef = useRef<View>(null);

  // 마운트 시 ref 등록, 언마운트 시 해제. drop 시점에 measureInWindow.
  useEffect(() => {
    registerDayRef(day.id, boxRef);
    return () => registerDayRef(day.id, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.id]);

  return (
    <View
      ref={boxRef}
      style={{
        borderRadius: radii.xl,
        borderWidth: 1,
        borderColor: isToday ? colors.line2 : colors.line,
        backgroundColor: tintedSurface(accent),
        padding: 12,
      }}
    >
      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setCollapsed((c) => !c);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Day ${dayNumber} ${collapsed ? "펼치기" : "접기"}`}
        accessibilityState={{ expanded: !collapsed }}
        hitSlop={8}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 4,
          paddingVertical: 4,
          gap: 10,
        }}
      >
        <View
          style={{
            transform: [{ rotate: collapsed ? "-90deg" : "0deg" }],
          }}
        >
          <ChevronDown size={14} color={accent} strokeWidth={strokeWidths.sm} />
        </View>
        <Eyebrow style={{ color: accent, fontSize: 12, letterSpacing: 1.7 }}>
          DAY {String(dayNumber).padStart(2, "0")}
        </Eyebrow>
        <BodyS style={{ color: colors.text2 }}>{fmtMd(day.date)}</BodyS>
        {isToday && (
          <View
            style={{
              marginLeft: 8,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: colors.cyan,
            }}
          >
            <Eyebrow style={{ color: colors.app }}>TODAY</Eyebrow>
          </View>
        )}
        <View style={{ flex: 1 }} />
        <Eyebrow style={{ color: colors.text4 }}>
          {day.items.length} Places
        </Eyebrow>
      </Pressable>

      {!collapsed && (
        <View style={{ marginTop: 10, gap: 6 }}>
          {/* 빈 Day — 첫 장소 가이드. 신규 사용자가 막히지 않도록. */}
          {day.items.length === 0 && (
            <MetaSm
              style={{
                color: colors.text3,
                textAlign: "center",
                marginTop: 4,
                marginBottom: 2,
              }}
            >
              아직 장소가 없어 — 검색하거나 직접 입력해 추가
            </MetaSm>
          )}
          {day.items.map((it, i) => {
            const place = placeById.get(it.placeId);
            if (!place) return null;
            return (
              <DayItemRow
                key={it.id}
                tripId={tripId}
                dayId={day.id}
                index={i + 1}
                accent={accent}
                item={it}
                place={place}
                onPress={() => onEditItem(it, place)}
                onFocusOnMap={() => onFocusOnMap(place)}
                registerItemRef={registerItemRef}
                onBeginDrag={onBeginDrag}
                onUpdateFinger={onUpdateFinger}
                onEndDrag={onEndDrag}
              />
            );
          })}
          <Pressable
            onPress={() => onAddPlace(day.id)}
            accessibilityRole="button"
            accessibilityLabel={`Day ${dayNumber} 에 장소 추가`}
            style={({ pressed }) => [
              { marginTop: day.items.length === 0 ? 0 : 6 },
              pressed && { opacity: 0.6 },
            ]}
          >
            <View
              style={{
                paddingVertical: 12,
                borderRadius: radii.md,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: colors.line,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <Plus size={14} color={colors.text3} strokeWidth={strokeWidths.sm} />
              <BodyS style={{ color: colors.text3, fontSize: 12 }}>
                장소 추가
              </BodyS>
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
});

// row 탭 → DayItemSheet (시간/소요/메모/카테고리). swipe-left → 삭제.
// grip → long-press 180ms → drag 활성. fingerY 추적, 손 떼면 drop.
function DayItemRow({
  tripId,
  dayId,
  index,
  accent,
  item,
  place,
  onPress,
  onFocusOnMap,
  registerItemRef,
  onBeginDrag,
  onUpdateFinger,
  onEndDrag,
}: {
  tripId: number;
  dayId: number;
  index: number;
  accent: string;
  item: TripDayItem;
  place: TripPlace;
  onPress: () => void;
  onFocusOnMap: () => void;
  registerItemRef: (id: number, info: ItemRefInfo | null) => void;
  onBeginDrag: (info: DragInfo, startY: number) => void;
  onUpdateFinger: (y: number) => void;
  onEndDrag: (endY: number) => void;
}) {
  const deleteMut = useDeletePlace(tripId);
  const rowRef = useRef<View>(null);

  // 마운트 시 ref + 위치 정보 등록. dayId / idx 변경 시 (재배치) 재등록.
  useEffect(() => {
    registerItemRef(item.id, { ref: rowRef, dayId, idx: index - 1 });
    return () => registerItemRef(item.id, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, dayId, index]);

  // drag 활성 시 haptic — long-press 가 "잡혔다" 는 신호.
  const onDragActivated = (info: DragInfo, y: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onBeginDrag(info, y);
  };

  // grip drag — long-press 180ms → 활성. callback 들이 useCallback (stable) 라
  // 가정하고 deps 에 포함 안 함. onFinalize 제거 — false-positive cancel 로
  // preview 가 사라지는 문제 회피.
  const dragGesture = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(180)
        .shouldCancelWhenOutside(false)
        .onStart((e) => {
          runOnJS(onDragActivated)(
            {
              itemId: item.id,
              fromDayId: dayId,
              fromIdx: index - 1,
              placeName: place.name,
              category: place.category,
            },
            e.absoluteY,
          );
        })
        .onUpdate((e) => {
          runOnJS(onUpdateFinger)(e.absoluteY);
        })
        .onEnd((e) => {
          runOnJS(onEndDrag)(e.absoluteY);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, dayId, index, place.name, place.category],
  );

  const onDelete = () => {
    Alert.alert(
      `"${place.name}" 삭제할까?`,
      "장소 자체가 trip에서 사라져 — 다른 Day 에도 있다면 함께 제거됨.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: () => deleteMut.mutate(place.id),
        },
      ],
    );
  };

  return (
    <SwipeRow onDelete={onDelete} radius={radii.md}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [pressed && { opacity: 0.92 }]}
      >
        <View
          ref={rowRef}
          style={{
            flexDirection: "row",
            alignItems: "stretch",
            gap: 8,
            paddingHorizontal: 4,
            paddingVertical: 8,
            backgroundColor: colors.app,
            borderWidth: 1,
            borderColor: colors.line,
          }}
        >
          {/* grip — long-press 180ms 후 drag 활성. */}
          <GestureDetector gesture={dragGesture}>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel={`${place.name} 드래그 핸들`}
              accessibilityHint="길게 눌러 다른 위치로 옮기기"
              style={{
                width: 24,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <GripVertical
                size={14}
                color={colors.text4}
                strokeWidth={strokeWidths.sm}
              />
            </View>
          </GestureDetector>
          <Text
            preset="bodyS"
            style={{
              color: accent,
              fontFamily: fonts.mono,
              fontWeight: "700",
              width: 10,
              textAlign: "center",
              alignSelf: "center",
            }}
          >
            {index}
          </Text>
          <View
            style={{
              width: 4,
              marginVertical: 2,
              borderRadius: radii.pill,
              backgroundColor: accent,
            }}
          />
          <View style={{ flex: 1, minWidth: 0, paddingRight: 4 }}>
            <Body
              numberOfLines={1}
              style={{ fontWeight: "500", fontSize: 13, lineHeight: 16 }}
            >
              {place.name}
            </Body>
            {!!place.address && (
              <MetaSm
                numberOfLines={1}
                style={{ color: colors.text2, marginTop: 2 }}
              >
                {place.address}
              </MetaSm>
            )}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginTop: 4,
              }}
            >
              {item.startTime ? (
                <Text
                  preset="monoMeta"
                  style={{
                    color: colors.text2,
                    fontWeight: "600",
                    fontSize: 11,
                  }}
                >
                  {item.startTime}
                  {item.durationMin != null && (
                    <Text
                      preset="monoMeta"
                      style={{
                        color: colors.text4,
                        fontWeight: "400",
                        fontSize: 11,
                      }}
                    >
                      {"  "}+{item.durationMin}m
                    </Text>
                  )}
                </Text>
              ) : (
                <MonoMeta
                  style={{
                    color: colors.text4,
                    fontSize: 11,
                    letterSpacing: 0.8,
                  }}
                >
                  + 시간 추가
                </MonoMeta>
              )}
              {!!item.memo && (
                <FileText
                  size={12}
                  color={colors.amber}
                  strokeWidth={strokeWidths.sm}
                  accessibilityLabel="메모 있음"
                />
              )}
            </View>
          </View>
          {/* 우측 지도 핀 버튼 — 좌표 있을 때만 활성. 탭 시 지도 자동 줌. */}
          <View style={{ alignSelf: "center" }}>
            <Pressable
              onPress={onFocusOnMap}
              disabled={place.lat == null || place.lng == null}
              accessibilityRole="button"
              accessibilityLabel={`${place.name} 지도에서 보기`}
              accessibilityState={{
                disabled: place.lat == null || place.lng == null,
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={({ pressed }) => [
                pressed && { opacity: 0.6 },
                (place.lat == null || place.lng == null) && { opacity: 0.3 },
              ]}
            >
              <View
                style={{
                  width: 32,
                  paddingVertical: 4,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MapPin
                  size={16}
                  color={colors.text3}
                  strokeWidth={strokeWidths.sm}
                />
              </View>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </SwipeRow>
  );
}
