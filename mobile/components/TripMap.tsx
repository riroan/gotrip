import { useMemo, useRef, useEffect } from "react";
import { View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from "react-native-maps";
import type { Region } from "react-native-maps";
import { Body, Eyebrow, MonoMeta } from "@/components/Text";
import { EmptyState } from "@/components/EmptyState";
import { colors, radii, shadows } from "@/lib/theme";
import { dayAccent } from "@/lib/colors";
import type { TripDay, TripDayItem, TripPlace } from "@/lib/trips";

type Props = {
  days: TripDay[];
  placeById: Map<number, TripPlace>;
  onPressItem: (item: TripDayItem, place: TripPlace) => void;
  // Plan 뷰 상단 strip 용. 빈 상태/범례 축소.
  compact?: boolean;
  // 지정 시 해당 Day 의 좌표만으로 fit (다른 Day 의 핀/라인은 계속 표시).
  focusedDayId?: number | null;
  // 단일 item 좌표 줌. 변경 시점마다 한 번 fit (epoch 로 트리거 — 같은
  // 좌표 재요청 시도 동작하도록).
  focusedCoord?: { lat: number; lng: number; epoch: number } | null;
  // 지도 빈 영역 탭. compact strip 에서 전체화면 모달 트리거용.
  onPressMap?: () => void;
  // 좌상단 Day legend 숨김 — 전체화면 모드에서 하단 칩이 대체.
  hideLegend?: boolean;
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

export function TripMap({
  days,
  placeById,
  onPressItem,
  compact,
  focusedDayId,
  focusedCoord,
  onPressMap,
  hideLegend,
}: Props) {
  const mapRef = useRef<MapView>(null);
  // 마커 탭 직후 MapView.onPress 가 함께 발화하는 케이스 가드 — 마커 탭이면
  // onPressMap 을 ~300ms 동안 무시.
  const recentMarkerPressRef = useRef(0);

  // Day 별로 좌표 있는 items 만 추려서 polyline + marker 데이터 생성.
  const allDayPaths = useMemo(() => {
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

  // 렌더링용 — focusedDayId 지정 시 그 Day 만, 없으면 전체. fit 계산도 동일.
  const dayPaths = useMemo(() => {
    if (focusedDayId == null) return allDayPaths;
    return allDayPaths.filter((d) => d.dayId === focusedDayId);
  }, [allDayPaths, focusedDayId]);

  // 렌더링되는 Day 들 (focused or all) 의 모든 좌표.
  const visibleCoords = useMemo(() => {
    const out: { lat: number; lng: number }[] = [];
    for (const d of dayPaths) {
      for (const p of d.points) {
        out.push({ lat: p.coord.latitude, lng: p.coord.longitude });
      }
    }
    return out;
  }, [dayPaths]);

  const initialRegion = useMemo(
    () => computeRegion(visibleCoords),
    [visibleCoords],
  );

  // active Day 변경 / 좌표 변경 시 fit.
  useEffect(() => {
    if (!mapRef.current || visibleCoords.length === 0) return;
    const coords = visibleCoords.map((c) => ({
      latitude: c.lat,
      longitude: c.lng,
    }));
    mapRef.current.fitToCoordinates(coords, {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: true,
    });
  }, [visibleCoords]);

  // 단일 item 줌 — focusedCoord.epoch 변경마다 한 번 animate. Day 자동 fit
  // 보다 우선 (마지막 useEffect 가 이김).
  useEffect(() => {
    if (!mapRef.current || !focusedCoord) return;
    mapRef.current.animateToRegion(
      {
        latitude: focusedCoord.lat,
        longitude: focusedCoord.lng,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      },
      500,
    );
  }, [focusedCoord]);

  if (visibleCoords.length === 0) {
    if (compact) {
      return (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
          }}
        >
          <MonoMeta style={{ color: colors.text4 }}>
            지도에 표시할 좌표 없음
          </MonoMeta>
        </View>
      );
    }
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
        onPress={
          onPressMap
            ? () => {
                if (Date.now() - recentMarkerPressRef.current < 300) return;
                onPressMap();
              }
            : undefined
        }
      >
        {/* Day 별 polyline — 같은 Day 안에서만 연결, 점이 2개 이상일 때만. */}
        {dayPaths.map((d) =>
          d.points.length > 1 ? (
            <Polyline
              key={`line-${d.dayId}`}
              coordinates={d.points.map((p) => p.coord)}
              strokeColor={d.accent}
              strokeWidth={3}
              lineCap="round"
              lineJoin="round"
            />
          ) : null,
        )}
        {dayPaths.flatMap((d) =>
          d.points.map((p, idx) => (
            <Marker
              key={`pin-${d.dayId}-${p.item.id}`}
              coordinate={p.coord}
              onPress={() => {
                recentMarkerPressRef.current = Date.now();
                onPressItem(p.item, p.place);
              }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <Pin color={d.accent} index={idx + 1} />
            </Marker>
          )),
        )}
      </MapView>
      {/* Day 범례 — compact 모드에선 숨김 (좁은 strip 에 너무 많은 정보). */}
      {!compact && !hideLegend && (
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
      )}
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
        borderRadius: radii.pill,
        backgroundColor: color,
        borderWidth: 2,
        borderColor: colors.app,
        ...shadows.card,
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
