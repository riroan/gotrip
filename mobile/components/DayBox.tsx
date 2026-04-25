import { View, Text, Pressable, Alert, ActionSheetIOS, Platform } from "react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  MoreHorizontal,
  FileText,
  GripVertical,
} from "lucide-react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import {
  useDeletePlace,
  type TripDay,
  type TripPlace,
  type TripDayItem,
} from "@/lib/trips";
import type { ItemBound, DayBound, DragState } from "@/lib/drag";

const DAY_ACCENTS = ["#5eebdb", "#a78bfa", "#f5b041"] as const;
const weekday = ["일", "월", "화", "수", "목", "금", "토"];

function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

const catColor = (c: string | null): string => {
  switch (c) {
    case "food":
      return "#ff7a99";
    case "sight":
      return "#6dd39b";
    case "cafe":
      return "#f5b041";
    case "stay":
      return "#a78bfa";
    default:
      return "#8a93a8";
  }
};

// surface 위에 accent 3% 알파 톤. RN 은 color-mix 미지원이라 hex 직접 계산.
// 결과는 매우 미묘하지만 Day 마다 다른 톤이 깔려 시각 리듬을 줌.
function tintedSurface(accent: string): string {
  const surface: [number, number, number] = [0x12, 0x1a, 0x2b];
  const accentRgb: Record<string, [number, number, number]> = {
    "#5eebdb": [0x5e, 0xeb, 0xdb],
    "#a78bfa": [0xa7, 0x8b, 0xfa],
    "#f5b041": [0xf5, 0xb0, 0x41],
  };
  const a = accentRgb[accent] ?? surface;
  const t = 0.04;
  const r = Math.round(surface[0] * (1 - t) + a[0] * t);
  const g = Math.round(surface[1] * (1 - t) + a[1] * t);
  const b = Math.round(surface[2] * (1 - t) + a[2] * t);
  return `rgb(${r},${g},${b})`;
}

// 한 Day 박스.
type Props = {
  tripId: number;
  day: TripDay;
  dayNumber: number;
  isToday: boolean;
  placeById: Map<number, TripPlace>;
  // 전체 Day 목록 — Day 간 이동 picker 에서 사용.
  allDays: TripDay[];
  onAddPlace: (dayId: number) => void;
  onEditItem: (item: TripDayItem, place: TripPlace) => void;
  onEditPlace: (place: TripPlace) => void;
  onMoveItem: (item: TripDayItem, fromDayId: number, toDayId: number) => void;
  // ─── drag ─────────────────────────
  registerItemBounds: (id: number, b: ItemBound | null) => void;
  registerDayBounds: (id: number, b: DayBound | null) => void;
  onBeginDrag: (info: DragState, startY: number) => void;
  onUpdateFinger: (y: number) => void;
  onEndDrag: (endY: number) => void;
  draggingItemId: number | null;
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
  registerItemBounds,
  registerDayBounds,
  onBeginDrag,
  onUpdateFinger,
  onEndDrag,
  draggingItemId,
}: Props) {
  const accent = DAY_ACCENTS[(dayNumber - 1) % DAY_ACCENTS.length];
  const [collapsed, setCollapsed] = useState(false);
  const boxRef = useRef<View>(null);
  const itemsRef = useRef<View>(null);

  // Day 박스 / 아이템 영역 bounds 등록 — drag drop target 계산용.
  // onLayout 으로 좌표 변경 감지 후 measureInWindow 로 절대 Y 캐시.
  const measureBox = () => {
    boxRef.current?.measureInWindow((_, y, __, h) => {
      const itemsTop = (() => {
        // itemsRef 가 잡히기 전이면 box 의 약 50% 지점으로 fallback.
        return undefined as unknown as number;
      })();
      const cur = registerDayBounds;
      // box 만 우선 등록, items 영역은 별도.
      // 통합 update — itemsRef 측정 후에만 정식 등록.
      cur(day.id, {
        boxTop: y,
        boxBottom: y + h,
        itemsTop: y, // 임시
        itemsBottom: y + h,
      });
    });
  };
  const measureItemsArea = () => {
    boxRef.current?.measureInWindow((_, by, __, bh) => {
      itemsRef.current?.measureInWindow((___, iy, ____, ih) => {
        registerDayBounds(day.id, {
          boxTop: by,
          boxBottom: by + bh,
          itemsTop: iy,
          itemsBottom: iy + ih,
        });
      });
    });
  };

  // 마운트 / 언마운트 시 bounds 등록 / 해제.
  useEffect(() => {
    return () => registerDayBounds(day.id, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.id]);

  return (
    <View
      ref={boxRef}
      onLayout={measureBox}
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: isToday ? "#2c3a58" : "#1f2a41",
        backgroundColor: tintedSurface(accent),
        padding: 12,
      }}
    >
      <Pressable
        onPress={() => setCollapsed((c) => !c)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 4,
          paddingVertical: 4,
          gap: 10,
        }}
      >
        <Text
          style={{
            color: accent,
            fontFamily: "GeistMono",
            fontWeight: "700",
            fontSize: 11,
            transform: [{ rotate: collapsed ? "-90deg" : "0deg" }],
          }}
        >
          ▼
        </Text>
        <Text
          style={{
            color: accent,
            fontFamily: "GeistMono",
            fontWeight: "700",
            fontSize: 12,
            letterSpacing: 1.7,
          }}
        >
          DAY {String(dayNumber).padStart(2, "0")}
        </Text>
        <Text
          style={{
            color: "#c7ccd9",
            fontFamily: "Geist",
            fontSize: 13,
          }}
        >
          {dayMarker(day.date)}
        </Text>
        {isToday && (
          <View
            style={{
              marginLeft: 8,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 4,
              backgroundColor: "#5eebdb",
            }}
          >
            <Text
              style={{
                color: "#0a111e",
                fontFamily: "GeistMono",
                fontWeight: "700",
                fontSize: 11,
                letterSpacing: 1.5,
              }}
            >
              TODAY
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }} />
        <Text
          style={{
            color: "#525c73",
            fontFamily: "GeistMono",
            fontSize: 11,
            letterSpacing: 1.5,
            textTransform: "uppercase",
          }}
        >
          {day.items.length} Places
        </Text>
      </Pressable>

      {!collapsed && (
        <View
          ref={itemsRef}
          onLayout={measureItemsArea}
          style={{ marginTop: 10, gap: 6 }}
        >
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
                registerItemBounds={registerItemBounds}
                onBeginDrag={onBeginDrag}
                onUpdateFinger={onUpdateFinger}
                onEndDrag={onEndDrag}
                isDragging={draggingItemId === it.id}
              />
            );
          })}
          {/* Pressable 의 style 함수형이 flexDirection 등 layout 을 무시하는 버그 회피 —
              layout 은 내부 View 로 분리. */}
          <Pressable
            onPress={() => onAddPlace(day.id)}
            style={({ pressed }) => [
              { marginTop: day.items.length === 0 ? 0 : 6 },
              pressed && { opacity: 0.6 },
            ]}
          >
            <View
              style={{
                paddingVertical: day.items.length === 0 ? 24 : 10,
                borderRadius: 12,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: "#1f2a41",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <Plus size={16} color="#8a93a8" strokeWidth={1.75} />
              <Text
                style={{
                  color: "#8a93a8",
                  fontFamily: "Geist",
                  fontSize: day.items.length === 0 ? 13 : 12,
                }}
              >
                장소 추가
              </Text>
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
}

// 한 줄 — 인덱스 / 카테고리 컬러바 / 이름·주소·시간·메모 / ⋯.
// 좌swipe → 빨간 trash → confirm → Place 자체 삭제 (후보풀 없는 모델이라 destructive).
// ⋯ kebab → ActionSheet (iOS) 또는 Alert (Android) → 장소 편집 / 삭제.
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
  registerItemBounds,
  onBeginDrag,
  onUpdateFinger,
  onEndDrag,
  isDragging,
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
  registerItemBounds: (id: number, b: ItemBound | null) => void;
  onBeginDrag: (info: DragState, startY: number) => void;
  onUpdateFinger: (y: number) => void;
  onEndDrag: (endY: number) => void;
  isDragging: boolean;
}) {
  const deleteMut = useDeletePlace(tripId);

  const otherDays = allDays.filter((d) => d.id !== currentDayId);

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

  // 두 번째 ActionSheet — 대상 Day picker.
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
            // 1초 정도 대기 — iOS 의 sheet dismiss 애니메이션 끝난 후 두 번째 sheet 띄움.
            setTimeout(showDayPicker, 350);
            return;
          }
          if (idx === options.length - 2) onEditPlace();
          if (idx === options.length - 1) onDelete();
        },
      );
    } else {
      const buttons: Array<{
        text: string;
        style?: "cancel" | "destructive";
        onPress?: () => void;
      }> = [{ text: "취소", style: "cancel" }];
      if (otherDays.length > 0)
        buttons.push({ text: "다른 Day 로 이동", onPress: showDayPicker });
      buttons.push({ text: "장소 편집", onPress: onEditPlace });
      buttons.push({ text: "삭제", style: "destructive", onPress: onDelete });
      Alert.alert(place.name, undefined, buttons);
    }
  };

  // 행 ref + onLayout 으로 bounds 등록. 좌표는 measureInWindow 비동기.
  const rowRef = useRef<View>(null);
  const measureSelf = () => {
    rowRef.current?.measureInWindow((_, y, __, h) => {
      registerItemBounds(item.id, {
        dayId,
        idx: index - 1,
        top: y,
        bottom: y + h,
      });
    });
  };
  useEffect(() => {
    return () => registerItemBounds(item.id, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  // 콜백 ref — props 가 매 렌더 새 함수라도 gesture 자체는 stable.
  const beginDragRef = useRef(onBeginDrag);
  const updateFingerRef = useRef(onUpdateFinger);
  const endDragRef = useRef(onEndDrag);
  useEffect(() => {
    beginDragRef.current = onBeginDrag;
    updateFingerRef.current = onUpdateFinger;
    endDragRef.current = onEndDrag;
  });

  // grip 8px 이상 움직이면 drag 활성. memoize 해서 부모 re-render 시에도
  // GestureDetector 가 같은 gesture 인스턴스 보고 mid-action 을 cancel 안 함.
  // shouldCancelWhenOutside(false) → 손가락이 grip 밖으로 나가도 계속 추적.
  const dragGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(8)
        .shouldCancelWhenOutside(false)
        .onStart((e) => {
          runOnJS(beginDragRef.current)(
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
          runOnJS(updateFingerRef.current)(e.absoluteY);
        })
        .onEnd((e) => {
          runOnJS(endDragRef.current)(e.absoluteY);
        })
        .onFinalize((e, success) => {
          // 캔슬되어도 drag state 정리.
          if (!success) runOnJS(endDragRef.current)(e.absoluteY);
        }),
    [item.id, dayId, index, place.name, place.category],
  );

  return (
    // SwipeRow 제거 — Swipeable 의 Pan gesture 가 grip 의 Pan 을 가로채 drag 가 동작 안 함.
    // 삭제는 kebab 메뉴로 (이미 ⋯ 메뉴에 있음). 추후 gesture coordination 해결되면 swipe 재도입.
    <View>
      {/* Pressable 의 style 함수형이 일부 환경에서 flexDirection 을 무시하는 버그 회피.
          Pressable 은 터치만, layout 은 내부 View 로. */}
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [pressed && { opacity: 0.92 }]}
      >
        <View
          ref={rowRef}
          onLayout={measureSelf}
          style={{
            flexDirection: "row",
            alignItems: "stretch",
            gap: 8,
            paddingHorizontal: 4,
            paddingVertical: 8,
            backgroundColor: "#0a111e",
            borderWidth: 1,
            borderColor: isDragging ? "#5eebdb" : "#1f2a41",
            opacity: isDragging ? 0.4 : 1,
          }}
        >
        {/* 좌측 grip — long-press 로 drag 활성. data-no-swipe 동등. */}
        <GestureDetector gesture={dragGesture}>
          <View
            style={{
              width: 24,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <GripVertical size={14} color="#525c73" strokeWidth={1.75} />
          </View>
        </GestureDetector>
        <Text
          style={{
            color: accent,
            fontFamily: "GeistMono",
            fontWeight: "700",
            fontSize: 13,
            width: 10,
            textAlign: "center",
            alignSelf: "center", // 세로 가운데
          }}
        >
          {index}
        </Text>
        <View
          style={{
            width: 4,
            marginVertical: 2,
            borderRadius: 9999,
            backgroundColor: catColor(place.category),
          }}
        />
        <View style={{ flex: 1, minWidth: 0, paddingRight: 4 }}>
          <Text
            numberOfLines={1}
            style={{
              color: "#f4f6fa",
              fontFamily: "Geist",
              fontWeight: "500",
              fontSize: 13,
              lineHeight: 16,
            }}
          >
            {place.name}
          </Text>
          {!!place.address && (
            <Text
              numberOfLines={1}
              style={{
                color: "#8a93a8",
                fontFamily: "Geist",
                fontSize: 11,
                lineHeight: 14,
                marginTop: 2,
              }}
            >
              {place.address}
            </Text>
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
                style={{
                  color: "#c7ccd9",
                  fontFamily: "GeistMono",
                  fontWeight: "600",
                  fontSize: 11,
                }}
              >
                {item.startTime}
                {item.durationMin != null && (
                  <Text style={{ color: "#525c73", fontWeight: "400" }}>
                    {"  "}+{item.durationMin}m
                  </Text>
                )}
              </Text>
            ) : (
              <Text
                style={{
                  color: "#525c73",
                  fontFamily: "GeistMono",
                  fontSize: 11,
                  letterSpacing: 0.8,
                }}
              >
                + 시간 추가
              </Text>
            )}
            {!!item.memo && (
              <FileText size={12} color="#f5b041" strokeWidth={1.75} />
            )}
          </View>
        </View>
        {/* alignSelf: center 가 외부 View 에 — Pressable 의 style 함수형은 layout 을 종종
            먹지 않으므로 wrapper 로 분리. 행이 세로 stretch 로 늘어나는 것 방지 →
            컬러바가 행 높이만큼 길어지는 문제 회피. */}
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
              <MoreHorizontal size={16} color="#525c73" strokeWidth={2} />
            </View>
          </Pressable>
        </View>
        </View>
      </Pressable>
    </View>
  );
}
