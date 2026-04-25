import { useMemo, useRef, useEffect } from "react";
import { View, Platform } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from "react-native-maps";
import type { Region } from "react-native-maps";
import { Body, Eyebrow, MonoMeta } from "@/components/Text";
import { EmptyState } from "@/components/EmptyState";
import { colors, radii } from "@/lib/theme";
import { dayAccent } from "@/lib/colors";
import type { TripDay, TripDayItem, TripPlace } from "@/lib/trips";

type Props = {
  days: TripDay[];
  placeById: Map<number, TripPlace>;
  onPressItem: (item: TripDayItem, place: TripPlace) => void;
};

// 모든 Day 의 좌표가 있는 item 들을 fit 시킬 region 계산.
function computeRegion(
  coords: { lat: number; lng: number }[],
): Region | null {
  if (coords.length === 0) return null;
  const lats = coords.map((c) => c.lat);
  const lngs = coords.map((c) => c.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latDelta = Math.max((maxLat - minLat) * 1.4, 0.02);
  const lngDelta = Math.max((maxLng - minLng) * 1.4, 0.02);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: latDelta,
    longitudeDelta: lngDelta,
  };
}

export function TripMap({ days, placeById, onPressItem }: Props) {
  const mapRef = useRef<MapView>(null);

  // Day 별로 좌표 있는 items 만 추려서 polyline + marker 데이터 생성.
  const dayPaths = useMemo(() => {
    return days.map((day, dayIdx) => {
      const accent = dayAccent(dayIdx + 1);
      const points = day.items
        .map((it) => {
          const place = placeById.get(it.placeId);
          if (!place || place.lat == null || place.lng == null) return null;
          return {
            item: it,
            place,
            coord: { latitude: place.lat, longitude: place.lng },
          };
        })
        .filter((x): x is NonNullable<typeof x> => x != null);
      return {
        dayId: day.id,
        dayNumber: dayIdx + 1,
        accent,
        points,
      };
    });
  }, [days, placeById]);

  const allCoords = useMemo(() => {
    const out: { lat: number; lng: number }[] = [];
    for (const d of dayPaths) {
      for (const p of d.points) {
        out.push({ lat: p.coord.latitude, lng: p.coord.longitude });
      }
    }
    return out;
  }, [dayPaths]);

  const initialRegion = useMemo(() => computeRegion(allCoords), [allCoords]);

  // Region 변화 시 fit. 새 장소 추가/삭제로 좌표 셋이 바뀔 때 view 도 따라감.
  useEffect(() => {
    if (!mapRef.current || allCoords.length === 0) return;
    const coords = allCoords.map((c) => ({
      latitude: c.lat,
      longitude: c.lng,
    }));
    mapRef.current.fitToCoordinates(coords, {
      edgePadding: { top: 80, right: 60, bottom: 120, left: 60 },
      animated: true,
    });
  }, [allCoords]);

  if (allCoords.length === 0) {
    return (
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
        <EmptyState
          title="지도에 표시할 장소가 없어"
          description={
            "장소 검색 (Google) 으로 추가하면 좌표가 잡혀.\n수동 입력은 좌표 없이 저장 — Map 표시 안 됨."
          }
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_DEFAULT}
        style={{ flex: 1 }}
        initialRegion={initialRegion ?? undefined}
        userInterfaceStyle="dark"
        showsCompass={false}
        showsPointsOfInterest={false}
      >
        {dayPaths.map((d) => (
          <Polyline
            key={`line-${d.dayId}`}
            coordinates={d.points.map((p) => p.coord)}
            strokeColor={d.accent}
            strokeWidth={3}
            lineDashPattern={Platform.OS === "ios" ? undefined : [1]}
          />
        ))}
        {dayPaths.flatMap((d) =>
          d.points.map((p, idx) => (
            <Marker
              key={`pin-${d.dayId}-${p.item.id}`}
              coordinate={p.coord}
              onPress={() => onPressItem(p.item, p.place)}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <Pin color={d.accent} index={idx + 1} />
            </Marker>
          )),
        )}
      </MapView>
      {/* Day 범례 — 각 Day 의 색 + 장소 수. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 12,
          top: 12,
          backgroundColor: colors.app + "cc",
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: colors.line,
          paddingHorizontal: 10,
          paddingVertical: 8,
          gap: 4,
        }}
      >
        {dayPaths.map((d) =>
          d.points.length === 0 ? null : (
            <View
              key={`legend-${d.dayId}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: radii.pill,
                  backgroundColor: d.accent,
                }}
              />
              <Eyebrow style={{ color: d.accent, fontSize: 10 }}>
                DAY {String(d.dayNumber).padStart(2, "0")}
              </Eyebrow>
              <MonoMeta style={{ color: colors.text3, fontSize: 11 }}>
                {d.points.length}
              </MonoMeta>
            </View>
          ),
        )}
      </View>
    </View>
  );
}

// 숫자 박힌 핀 — Day accent 색.
function Pin({ color, index }: { color: string; index: number }) {
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: color,
        borderWidth: 2,
        borderColor: colors.app,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 4,
        elevation: 4,
      }}
    >
      <Body
        style={{
          color: colors.app,
          fontFamily: "GeistMono",
          fontWeight: "700",
          fontSize: 12,
          lineHeight: 14,
        }}
      >
        {index}
      </Body>
    </View>
  );
}
