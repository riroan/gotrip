import { View, Text, Pressable } from "react-native";
import { useState } from "react";
import { ChevronDown, Plus, MoreVertical, FileText } from "lucide-react-native";
import type { TripDay, TripPlace, TripDayItem } from "@/lib/trips";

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

// 한 Day 박스 — DAY 0N + 날짜 + (TODAY) + N Places + 펼침/접힘.
// 본체 클릭 = 펼침/접힘. 아이템 행은 아래에 list. 마지막에 "+ 장소 추가" dashed 버튼.
type Props = {
  day: TripDay;
  dayNumber: number;
  isToday: boolean;
  placeById: Map<number, TripPlace>;
  onAddPlace: (dayId: number) => void;
  onEditItem: (item: TripDayItem, place: TripPlace) => void;
};

export function DayBox({
  day,
  dayNumber,
  isToday,
  placeById,
  onAddPlace,
  onEditItem,
}: Props) {
  const accent = DAY_ACCENTS[(dayNumber - 1) % DAY_ACCENTS.length];
  const [collapsed, setCollapsed] = useState(false);

  return (
    <View
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: isToday
          ? "#2c3a58"
          : "#1f2a41",
        backgroundColor: "#121a2b",
        padding: 12,
      }}
    >
      <Pressable
        onPress={() => setCollapsed((c) => !c)}
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          paddingHorizontal: 4,
          paddingVertical: 4,
        }}
      >
        <View
          style={{
            transform: [{ rotate: collapsed ? "-90deg" : "0deg" }],
            marginRight: 8,
          }}
        >
          <ChevronDown size={14} color={accent} strokeWidth={2.25} />
        </View>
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
            marginLeft: 10,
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
        <View style={{ marginTop: 10, gap: 6 }}>
          {day.items.map((it, i) => {
            const place = placeById.get(it.placeId);
            if (!place) return null;
            return (
              <DayItemRow
                key={it.id}
                index={i + 1}
                accent={accent}
                item={it}
                place={place}
                onPress={() => onEditItem(it, place)}
              />
            );
          })}
          <Pressable
            onPress={() => onAddPlace(day.id)}
            style={({ pressed }) => [
              {
                marginTop: day.items.length === 0 ? 0 : 6,
                paddingVertical: day.items.length === 0 ? 24 : 10,
                borderRadius: 12,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: "#1f2a41",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              },
              pressed && {
                backgroundColor: "#1a2438",
                borderColor: "#2c3a58",
              },
            ]}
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
          </Pressable>
        </View>
      )}
    </View>
  );
}

// 한 줄 — 인덱스 / 카테고리 컬러바 / 이름·주소·시간 / ⋮ 메뉴.
function DayItemRow({
  index,
  accent,
  item,
  place,
  onPress,
}: {
  index: number;
  accent: string;
  item: TripDayItem;
  place: TripPlace;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 6,
          paddingVertical: 8,
          borderRadius: 12,
          backgroundColor: "#0a111e",
          borderWidth: 1,
          borderColor: "#1f2a41",
        },
        pressed && { borderColor: "#2c3a58" },
      ]}
    >
      <Text
        style={{
          color: accent,
          fontFamily: "GeistMono",
          fontWeight: "700",
          fontSize: 13,
          width: 20,
          textAlign: "center",
        }}
      >
        {index}
      </Text>
      <View
        style={{
          width: 4,
          alignSelf: "stretch",
          marginVertical: 2,
          borderRadius: 9999,
          backgroundColor: catColor(place.category),
        }}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            color: "#f4f6fa",
            fontFamily: "Geist",
            fontWeight: "500",
            fontSize: 13,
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
                letterSpacing: 1.2,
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
      <View
        style={{
          width: 32,
          height: 32,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MoreVertical size={16} color="#525c73" strokeWidth={2} />
      </View>
    </Pressable>
  );
}
