import {
  View,
  Pressable,
  Alert,
  ActionSheetIOS,
  Platform,
  LayoutAnimation,
  UIManager,
} from "react-native";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  Plus,
  MoreHorizontal,
  FileText,
  GripVertical,
  ChevronDown,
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
import { Body, BodyS, Eyebrow, MonoMeta, Text } from "@/components/Text";
import { colors, fonts, radii } from "@/lib/theme";
import { catColor, dayAccent, tintedSurface } from "@/lib/colors";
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
  allDays: TripDay[];
  onAddPlace: (dayId: number) => void;
  onEditItem: (item: TripDayItem, place: TripPlace) => void;
  onEditPlace: (place: TripPlace) => void;
  onMoveItem: (item: TripDayItem, fromDayId: number, toDayId: number) => void;
  // drag 인프라 — ref 등록만, 좌표는 drop 시점에 fresh measure.
  registerItemRef: (id: number, info: ItemRefInfo | null) => void;
  registerDayRef: (id: number, ref: RefObject<View | null> | null) => void;
  onBeginDrag: (info: DragInfo, startY: number) => void;
  onUpdateFinger: (y: number) => void;
  onEndDrag: (endY: number) => void;
};

export function DayBox({
  tripId,
  day,
  dayNumber,
  isToday,
  placeById,
  allDays,
  onAddPlace,
  onEditItem,
  onEditPlace,
  onMoveItem,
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
          <ChevronDown size={14} color={accent} strokeWidth={2.25} />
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
                allDays={allDays}
                currentDayId={day.id}
                onPress={() => onEditItem(it, place)}
                onEditPlace={() => onEditPlace(place)}
                onMoveTo={(toDayId) => onMoveItem(it, day.id, toDayId)}
                registerItemRef={registerItemRef}
                onBeginDrag={onBeginDrag}
                onUpdateFinger={onUpdateFinger}
                onEndDrag={onEndDrag}
              />
            );
          })}
          <Pressable
            onPress={() => onAddPlace(day.id)}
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
              <Plus size={14} color={colors.text3} strokeWidth={1.75} />
              <BodyS style={{ color: colors.text3, fontSize: 12 }}>
                장소 추가
              </BodyS>
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
}

// ⋯ kebab → ActionSheet → 장소 편집 / 다른 Day 로 이동 / 삭제.
// grip → long-press 180ms → drag 활성. fingerY 추적, 손 떼면 drop.
function DayItemRow({
  tripId,
  dayId,
  index,
  accent,
  item,
  place,
  allDays,
  currentDayId,
  onPress,
  onEditPlace,
  onMoveTo,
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
  allDays: TripDay[];
  currentDayId: number;
  onPress: () => void;
  onEditPlace: () => void;
  onMoveTo: (toDayId: number) => void;
  registerItemRef: (id: number, info: ItemRefInfo | null) => void;
  onBeginDrag: (info: DragInfo, startY: number) => void;
  onUpdateFinger: (y: number) => void;
  onEndDrag: (endY: number) => void;
}) {
  const deleteMut = useDeletePlace(tripId);
  const otherDays = allDays.filter((d) => d.id !== currentDayId);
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
      "이 장소를 삭제할까?",
      `"${place.name}" — Day 배치도 모두 사라져. 되돌릴 수 없음.`,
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

  const showDayPicker = () => {
    if (otherDays.length === 0) return;
    const labels = otherDays.map((d) => `Day ${d.order + 1}`);
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: `${place.name} 옮기기`,
          options: ["취소", ...labels],
          cancelButtonIndex: 0,
          userInterfaceStyle: "dark",
        },
        (idx) => {
          if (idx === 0) return;
          const target = otherDays[idx - 1];
          if (target) onMoveTo(target.id);
        },
      );
    } else {
      Alert.alert(`${place.name} 옮기기`, undefined, [
        { text: "취소", style: "cancel" },
        ...otherDays.map((d) => ({
          text: `Day ${d.order + 1}`,
          onPress: () => onMoveTo(d.id),
        })),
      ]);
    }
  };

  const onKebab = () => {
    const moveOption = otherDays.length > 0 ? ["다른 Day 로 이동"] : [];
    if (Platform.OS === "ios") {
      const options = ["취소", ...moveOption, "장소 편집", "삭제"];
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex: 0,
          destructiveButtonIndex: options.length - 1,
          userInterfaceStyle: "dark",
        },
        (idx) => {
          if (idx === 0) return;
          if (otherDays.length > 0 && idx === 1) {
            setTimeout(showDayPicker, 350);
            return;
          }
          if (idx === options.length - 2) onEditPlace();
          if (idx === options.length - 1) onDelete();
        },
      );
    } else {
      const buttons: {
        text: string;
        style?: "cancel" | "destructive";
        onPress?: () => void;
      }[] = [{ text: "취소", style: "cancel" }];
      if (otherDays.length > 0)
        buttons.push({ text: "다른 Day 로 이동", onPress: showDayPicker });
      buttons.push({ text: "장소 편집", onPress: onEditPlace });
      buttons.push({ text: "삭제", style: "destructive", onPress: onDelete });
      Alert.alert(place.name, undefined, buttons);
    }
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
              style={{
                width: 24,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <GripVertical size={14} color={colors.text4} strokeWidth={1.75} />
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
              backgroundColor: catColor(place.category),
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
              <BodyS
                numberOfLines={1}
                style={{
                  color: colors.text3,
                  fontSize: 11,
                  lineHeight: 14,
                  marginTop: 2,
                }}
              >
                {place.address}
              </BodyS>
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
                <FileText size={12} color={colors.amber} strokeWidth={1.75} />
              )}
            </View>
          </View>
          <View style={{ alignSelf: "center" }}>
            <Pressable
              onPress={onKebab}
              hitSlop={8}
              style={({ pressed }) => [pressed && { opacity: 0.6 }]}
            >
              <View
                style={{
                  width: 32,
                  paddingVertical: 4,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MoreHorizontal size={16} color={colors.text4} strokeWidth={2} />
              </View>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </SwipeRow>
  );
}
