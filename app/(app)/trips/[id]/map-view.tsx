"use client";

// Map 뷰. @vis.gl/react-google-maps + @googlemaps/js-api-loader.
// Day 선택별 동선 폴리라인 + 번호 핀 + Plan↔Map 양방향 동기화.
// Map 이라는 이름은 globalThis.Map 과 충돌하므로 GMap 으로 alias
import { useLightTheme } from "@/components/theme-picker";
import { DAY_ACCENTS as DAY_ACCENT_VARS } from "./plan-view-helpers";
import { House } from "lucide-react";
import {
  Map as GMap,
  AdvancedMarker,
  Pin,
  useMap,
} from "@vis.gl/react-google-maps";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { IconButton } from "@/components/ui";
import { DAY_ACCENTS, BRAND } from "@/lib/brand-colors";
import { DirectionsMenu } from "./directions-menu";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { tzCenter } from "@/lib/search-bias";
import { dayHops, stayHomeOn } from "@/lib/day-hops";
import { useStoreSearch } from "./map-store-search";

// 이보다 멀면 "도시를 옮긴 날"로 보고 전체 지도에서 이음
const CITY_HOP_KM = 30;

type Props = {
  trip: TripDetail;
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
  onBackToPlan: (placeId: number | null) => void;
  // Plan 탭의 작은 지도 strip 모드. 높이를 컨테이너 풀로 채우고 SelectedCard 숨김.
  compact?: boolean;
  // compact 모드에서 우상단 확장 버튼 클릭 시.
  onExpandFull?: () => void;
  // 외부에서 활성 Day 를 제어하고 싶을 때 (Plan 스크롤 동기화).
  // 둘 다 제공되면 controlled, 아니면 내부 state.
  dayIdx?: number | "all";
  onDayIdxChange?: (v: number | "all") => void;
  // 사용자 현재 위치 핀 (Today 탭). fitBounds 에서 제외 — trip 영역 밖이면
  // 지도가 엉뚱하게 zoom-out 되는 문제 방지. 단순 표시용.
  userLocation?: { lat: number; lng: number } | null;
  // Map 전체화면 Dialog 안에서 사용. compact 처럼 컨테이너를 100% 채우지만
  // SelectedCard 는 보임 (큰 공간이라). 외부 Dialog 의 닫기 버튼이 따로 있어
  // expand 버튼은 안 그림.
  fullscreen?: boolean;
  // 전체 화면을 열 때 보여 줄 Day — 예전엔 늘 Day 1 이라 보던 날·"지도에서 보기"로 고른 곳이 안 나왔음
  initialDayIdx?: number | "all";
  // Day 칩 줄 숨김 — Today 탭처럼 오늘로 고정된 지도에서 눌러도 안 바뀌는 칩이 헷갈렸음
  hideDayTabs?: boolean;
  // 발자취 재생 — 핀을 순서대로 앞에서 N개만 그림 (지도 범위는 전체 기준이라 흔들리지 않음)
  reveal?: number;
};


export function MapView({
  trip,
  selectedPlaceId,
  onSelectPlace,
  onBackToPlan,
  compact,
  onExpandFull,
  dayIdx,
  onDayIdxChange,
  userLocation,
  fullscreen,
  initialDayIdx,
  hideDayTabs,
  reveal,
}: Props) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const light = useLightTheme();
  const [internalDayIdx, setInternalDayIdx] = useState<number | "all">(initialDayIdx ?? 0);
  // controlled 면 외부 prop, 아니면 내부 state.
  const controlled = dayIdx !== undefined && onDayIdxChange !== undefined;
  const selectedDayIdx = controlled ? dayIdx : internalDayIdx;
  const setSelectedDayIdx = controlled ? onDayIdxChange : setInternalDayIdx;
  // 지도에서 가게 찾기 — 큰 지도(전체 화면)에서만
  const store = useStoreSearch(trip, selectedDayIdx, hideDayTabs ? "0.75rem" : "3.5rem");

  if (!apiKey) {
    if (compact) {
      // strip 모드에선 경고 카드 자리 안 잡고 조용히 빠짐.
      return null;
    }
    return (
      <div className="mx-5 mt-5 rounded-[var(--radius-xl)] border border-dashed border-[var(--color-warn)]/40 bg-[color-mix(in_oklab,var(--color-warn)_8%,transparent)] p-6">
        <div className="flex gap-3">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-5 h-5 shrink-0 mt-0.5 text-[var(--color-warn)]"
            aria-hidden
          >
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M12 8v4M12 16h.01"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <div className="text-body-s font-semibold text-[var(--color-warn)] mb-1">
              지도 API 키가 없어
            </div>
            <p className="text-caption text-[var(--color-text-2)] leading-relaxed">
              Google Cloud Console 에서 Maps JS + Places API 키 발급 →{" "}
              <code className="px-1 font-mono text-[var(--color-text-3)]">.env</code>{" "}
              의{" "}
              <code className="font-mono text-[var(--color-text-3)]">
                NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
              </code>{" "}
              채우고 서버 재시작.
            </p>
            <p className="text-micro text-[var(--color-text-4)] mt-2">
              Tip: HTTP referrer 제한 + 일일 quota 상한 같이 걸어둬야 실수 과금 방지.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        compact || fullscreen
          ? "relative h-full w-full"
          : "relative h-[calc(100dvh-200px)] min-h-[440px] mx-5 my-5"
      }
    >
      <GMap
        // 테마가 바뀌면 지도를 새로 그림 (colorScheme 은 생성 때만 적용)
        key={light ? "light" : "dark"}
        mapId="gotrip-dark"
        defaultCenter={tzCenter(trip.timezone, trip.title) ?? { lat: 35.01, lng: 135.77 }}
        defaultZoom={12}
        // compact (Plan/Today 상단 미니지도 strip): cooperative — 한 손가락 = 페이지 스크롤,
        // 두 손가락 = 지도 팬. iPhone PWA 에서 220px sticky strip 위에서 시작한 스크롤이
        // greedy 로 잡혀 페이지가 안 움직이던 문제 해결.
        // fullscreen / Map 탭: greedy — 지도가 viewport 의 메인 콘텐츠라 한 손가락 팬이 자연.
        gestureHandling={compact ? "cooperative" : "greedy"}
        disableDefaultUI
        colorScheme={light ? "LIGHT" : "DARK"}
        className={
          compact
            ? "dark-map w-full h-full overflow-hidden border-y border-[var(--color-line)]"
            : fullscreen
              ? "dark-map w-full h-full overflow-hidden"
              : "dark-map w-full h-full rounded-[var(--radius-xl)] overflow-hidden border border-[var(--color-line)]"
        }
      >
        <DayPins
          trip={trip}
          selectedDayIdx={selectedDayIdx}
          selectedPlaceId={selectedPlaceId}
          onSelectPlace={onSelectPlace}
          reveal={reveal}
          // 전체 화면은 위에 Day 칩 + 가게 찾기 줄이 덮여 있어 핀이 그 밑에 숨었음
          topPad={fullscreen && !hideDayTabs ? 150 : 60}
          hold={!compact && store.searching}
        />
        {!compact && store.pins}
        {userLocation && (
          <AdvancedMarker
            position={userLocation}
            title="현재 위치"
            zIndex={9999}
          >
            <UserLocationDot />
          </AdvancedMarker>
        )}
      </GMap>

      {!hideDayTabs && (
        <DayTabs
          days={trip.days.length}
          value={selectedDayIdx}
          onChange={setSelectedDayIdx}
          dates={trip.days.map((d) => formatDayMarker(d.date))}
          // 오른쪽 '전체' 버튼 자리를 비움 — 칩이 버튼 밑으로 숨어 못 누르던 것
          reserveRight={compact && !!onExpandFull}
        />
      )}

      {/* compact 모드: 우상단 확장 → 전체 Dialog. 아이콘 only 였는데 사용자가 인지 못함
          (DayTabs 와 시각 충돌, fullscreen entry 못 찾음) → 라벨 pill 로 명확화. */}
      {compact && onExpandFull && (
        <button
          type="button"
          onClick={onExpandFull}
          aria-label="전체 지도 보기"
          className="pressable tap-target absolute top-3 right-3 h-8 px-2.5 rounded-[var(--radius-pill)] inline-flex items-center gap-1 backdrop-blur border border-[var(--color-line)] text-micro font-mono font-bold tracking-wider uppercase"
          style={{
            background: "color-mix(in oklab, var(--color-app) 90%, transparent)",
            boxShadow: "var(--shadow-2)",
            color: "var(--color-text-2)",
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5" aria-hidden>
            <path
              d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          전체
        </button>
      )}

      {/* 선택된 핀 정보 카드 — compact 외(Map 탭/fullscreen Dialog) 에서 표시 */}
      {!compact && store.overlay}
      {!compact && !store.active && selectedPlaceId != null && (
        <SelectedCard
          trip={trip}
          placeId={selectedPlaceId}
          onBack={() => onBackToPlan(selectedPlaceId)}
          onClose={() => onSelectPlace(null)}
        />
      )}
    </div>
  );
}

function DayTabs({
  days,
  value,
  onChange,
  dates,
  reserveRight,
}: {
  days: number;
  value: number | "all";
  onChange: (v: number | "all") => void;
  dates?: string[]; // 접근성 이름용 "12.9 수" (한 달 여행이면 D12 만으로는 날짜를 모름)
  reserveRight?: boolean;
}) {
  // 긴 여행(한 달 살기)에서 칩이 30개 넘게 가로로 늘어남 → 선택된 칩이 보이게 칩 줄만 가로 스크롤
  // (scrollIntoView 는 페이지 세로 스크롤까지 움직여서 직접 scrollLeft 계산).
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    const chip = bar?.querySelector<HTMLElement>("[data-active]");
    if (!bar || !chip) return;
    const target = chip.offsetLeft - bar.clientWidth / 2 + chip.offsetWidth / 2;
    bar.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [value]);
  return (
    <div
      ref={barRef}
      className={cn(
        "absolute top-3 left-3 flex gap-0.5 rounded-[var(--radius-pill)] backdrop-blur border border-[var(--color-line)] p-1 overflow-x-auto scrollbar-hidden",
        reserveRight ? "right-[5.5rem]" : "right-3",
      )}
      style={{
        background: "color-mix(in oklab, var(--color-app) 90%, transparent)",
        boxShadow: "var(--shadow-2)",
        maxWidth: "fit-content",
      }}
    >
      {/* ALL 을 맨 앞에 — 칩이 많으면 끝에 있는 ALL 은 화면 밖이라 찾기 어려웠음 */}
      <button
        type="button"
        onClick={() => onChange("all")}
        data-active={value === "all" || undefined}
        aria-pressed={value === "all"}
        className="pressable tap-target shrink-0 px-2.5 h-6 rounded-[var(--radius-pill)] text-micro font-mono font-bold tracking-wider transition-colors"
        style={{
          color: value === "all" ? "var(--color-app)" : "var(--color-text-3)",
          background: value === "all" ? "var(--color-text-2)" : "transparent",
        }}
      >
        ALL
      </button>
      {Array.from({ length: days }).map((_, i) => {
        // 칩 글자색은 테마를 따르는 CSS 변수 (지도 핀은 HEX 가 필요해 DAY_ACCENTS 그대로)
        const accent = DAY_ACCENT_VARS[i % DAY_ACCENT_VARS.length];
        const active = value === i;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i)}
            data-active={active || undefined}
            aria-pressed={active}
            aria-label={dates?.[i] ? `Day ${i + 1} ${dates[i]}` : `Day ${i + 1}`}
            className="pressable tap-target shrink-0 px-2.5 h-6 rounded-[var(--radius-pill)] text-micro font-mono font-bold tracking-wider transition-colors"
            style={{
              color: active ? "var(--color-app)" : accent,
              background: active ? accent : "transparent",
            }}
          >
            D{i + 1}
          </button>
        );
      })}
    </div>
  );
}

function DayPins({
  trip,
  selectedDayIdx,
  selectedPlaceId,
  onSelectPlace,
  reveal,
  topPad,
  hold,
}: {
  topPad: number;
  /** 가게를 찾는 중 — 찾은 곳을 일정에 넣어도 보던 지도 그대로 */
  hold: boolean;
  trip: TripDetail;
  selectedDayIdx: number | "all";
  selectedPlaceId: number | null;
  onSelectPlace: (id: number | null) => void;
  reveal?: number;
}) {
  const map = useMap();

  const visibleDayIdxs = useMemo(() => {
    if (selectedDayIdx === "all") return trip.days.map((_, i) => i);
    return [selectedDayIdx];
  }, [selectedDayIdx, trip.days]);

  const pins = useMemo(() => {
    const arr: Array<{
      key: string;
      placeId: number;
      dayIdx: number;
      order: number;
      lat: number;
      lng: number;
      color: string;
      name: string;
      /** 숙소 — 번호 대신 집 아이콘 핀 (지도에서 '우리 집' 찾기) */
      stay: boolean;
    }> = [];
    for (const dIdx of visibleDayIdxs) {
      const d = trip.days[dIdx];
      if (!d) continue;
      const accent = DAY_ACCENTS[dIdx % DAY_ACCENTS.length];
      d.items.forEach((it, i) => {
        const place = trip.places.find((p) => p.id === it.placeId);
        if (!place || place.lat == null || place.lng == null) return;
        arr.push({
          key: `d${dIdx}-i${it.id}`,
          placeId: place.id,
          dayIdx: dIdx,
          order: i,
          lat: place.lat,
          lng: place.lng,
          color: accent,
          name: placeLabel(place),
          stay: place.category === "stay",
        });
      });
    }
    const empty = arr.length === 0;
    // 고른 날 밤에 묵는 숙소는 그날 일정에 없어도 집 핀으로 — 한 달 살기는 대부분의 날이 숙소에서 시작하는데
    // 숙소는 체크인 날에만 들어 있어서 나머지 날 지도엔 집이 없었음 (빈 날은 도시 한가운데만 보였음)
    if (selectedDayIdx !== "all") {
      const iso = trip.days[selectedDayIdx]?.date.slice(0, 10);
      const home = iso ? stayHomeOn(trip, iso) : undefined;
      if (home && !arr.some((p) => p.placeId === home.id)) {
        arr.push({
          key: `home-${home.id}`,
          placeId: home.id,
          dayIdx: -1,
          order: -1,
          lat: home.lat!,
          lng: home.lng!,
          color: DAY_ACCENTS[selectedDayIdx % DAY_ACCENTS.length],
          name: placeLabel(home),
          stay: true,
        });
      }
    }
    // 전체 보기에선 "날짜 미정" 장소도 회색 핀으로 — 어느 날에 넣을지 위치 보고 고르기 (Wanderlog).
    // 고른 날이 비어 있을 때도 — 장소를 담기만 하고 날짜를 안 정했으면 지도가 빈 채 기본 도시에 머물렀음
    if (selectedDayIdx === "all" || empty) {
      const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
      for (const place of trip.places) {
        if (assigned.has(place.id) || place.lat == null || place.lng == null) continue;
        arr.push({
          key: `u-${place.id}`,
          placeId: place.id,
          dayIdx: -1,
          order: -1,
          lat: place.lat,
          lng: place.lng,
          color: "#8a93a8",
          name: `${placeLabel(place)} (날짜 미정)`,
          stay: place.category === "stay",
        });
      }
    }
    return arr;
  }, [visibleDayIdxs, selectedDayIdx, trip]);
  const shown = useMemo(() => (reveal == null ? pins : pins.slice(0, reveal)), [pins, reveal]);

  // fitBounds — 선택된 pin 있으면 거기로 강조, 없으면 전체.
  // 자리가 바뀔 때만 다시 맞춤: 다녀왔어 체크·메모·다른 기기 저장만으로도 pins 가 새로 만들어져서 보던 위치·확대가 날아갔음
  const spots = JSON.stringify(pins.map((p) => [p.placeId, p.lat, p.lng]));
  const seen = useRef<{ map: google.maps.Map; view: string } | null>(null);
  useEffect(() => {
    if (!map) return;
    const view = `${selectedDayIdx}/${selectedPlaceId}`;
    const same = seen.current?.map === map && seen.current.view === view;
    seen.current = { map, view };
    if (hold && same) return;
    const pins = (JSON.parse(spots) as [number, number, number][]).map(([placeId, lat, lng]) => ({ placeId, lat, lng }));
    if (selectedPlaceId != null) {
      const sp = pins.find((p) => p.placeId === selectedPlaceId);
      if (sp) {
        map.panTo({ lat: sp.lat, lng: sp.lng });
        // 이미 줌이 멀면 적당히 당기기
        const z = map.getZoom() ?? 12;
        if (z < 14) map.setZoom(14);
        return;
      }
    }
    if (pins.length === 0) return;
    // 한 곳뿐이면 fitBounds 가 끝까지 당겨 빈 화면처럼 보임 → 동네가 보이는 줌으로
    if (pins.length === 1) {
      map.setCenter({ lat: pins[0].lat, lng: pins[0].lng });
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const p of pins) bounds.extend({ lat: p.lat, lng: p.lng });
    map.fitBounds(bounds, { top: topPad, bottom: 40, left: 40, right: 40 });
    // hold 는 지금 값만 봄 — 찾기를 끝냈다고 지도가 튀지 않게
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, spots, selectedDayIdx, selectedPlaceId, topPad]);

  // 밝은 지도에선 연한 회색 점선이 안 보여서 진하게
  const lightMap = useLightTheme();
  useEffect(() => {
    if (!map) return;
    const lines: google.maps.Polyline[] = [];
    const byDay = new Map<number, Array<{ lat: number; lng: number }>>();
    const accentByDay = new Map<number, string>();
    for (const p of shown) {
      if (p.dayIdx < 0) continue; // 날짜 미정 핀은 동선 선 없음
      if (!byDay.has(p.dayIdx)) byDay.set(p.dayIdx, []);
      byDay.get(p.dayIdx)!.push({ lat: p.lat, lng: p.lng });
      accentByDay.set(p.dayIdx, p.color);
    }
    for (const [dayIdx, path] of byDay) {
      if (path.length < 2) continue;
      const poly = new google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: accentByDay.get(dayIdx) ?? BRAND.cyan,
        strokeOpacity: 0.9,
        strokeWeight: 2.5,
        icons: [
          {
            icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 3 },
            offset: "0",
            repeat: "10px",
          },
        ],
      });
      poly.setMap(map);
      lines.push(poly);
    }
    // 도시를 옮기는 길 잇기 (전체 보기만) — 전날 묵은 숙소 → 그날 첫 핀, 당일치기면 마지막 핀 → 숙소. 회색 가는 점선.
    // 같은 도시 안(30km 미만)은 안 이음: 한 달 살기면 선만 수십 개. 규칙은 lib/day-hops.
    // 발자취 재생 중엔 핀이 하나씩 늘어나므로 돌아오는 선은 다 보인 뒤에만.
    const homePt = (i: number) => {
      const p = trip.days[i] && stayHomeOn(trip, trip.days[i].date.slice(0, 10));
      return p ? { lat: p.lat!, lng: p.lng! } : null;
    };
    const hops =
      selectedDayIdx === "all"
        ? dayHops(trip.days.map((_, i) => ({ pins: byDay.get(i) ?? [], homeBefore: homePt(i - 1), home: reveal == null ? homePt(i) : null })), CITY_HOP_KM)
        : (() => {
            // 하루만 볼 때: 같은 숙소에서 다녀오는 먼 당일치기(30km+)는 숙소 → 첫 핀 한 줄
            // (전체 보기엔 선이 있는데 그날만 보면 집 핀과 핀이 따로 떠 있었음). 숙소를 옮기는 날은 그날 동선이 이미 이음.
            const h = homePt(selectedDayIdx);
            const prev = homePt(selectedDayIdx - 1);
            return h && prev && h.lat === prev.lat && h.lng === prev.lng
              ? dayHops([{ pins: byDay.get(selectedDayIdx) ?? [], homeBefore: h }], CITY_HOP_KM)
              : [];
          })();
    for (const [from, to] of hops) {
      const hop = new google.maps.Polyline({
        path: [from, to],
        geodesic: true,
        strokeOpacity: 0,
        icons: [
          {
            icon: { path: "M 0,-1 0,1", strokeColor: lightMap ? "#5b6478" : "#aab2c5", strokeOpacity: 1, scale: 3 },
            offset: "0",
            repeat: "12px",
          },
        ],
      });
      hop.setMap(map);
      lines.push(hop);
    }
    return () => {
      for (const l of lines) l.setMap(null);
    };
  }, [map, shown, lightMap, trip, selectedDayIdx, reveal]);

  return (
    <>
      {shown.map((p) => {
        const active = selectedPlaceId === p.placeId;
        return (
          <AdvancedMarker
            key={p.key}
            position={{ lat: p.lat, lng: p.lng }}
            title={p.name}
            onClick={() => onSelectPlace(p.placeId)}
          >
            {p.stay ? (
              <span
                className="flex items-center justify-center rounded-full border-2 shadow-[var(--shadow-2)] transition-transform"
                style={{
                  width: 30,
                  height: 30,
                  background: "#a78bfa",
                  borderColor: active ? "#ffffff" : "#0a111e",
                  transform: active ? "scale(1.25)" : undefined,
                }}
              >
                <House aria-hidden className="w-4 h-4" color="#0a111e" strokeWidth={2.5} />
              </span>
            ) : (
              <Pin
                background={p.color}
                borderColor={active ? "#ffffff" : p.color}
                glyphColor="#0a111e"
                glyph={p.dayIdx < 0 ? "?" : String(p.order + 1)}
                scale={active ? 1.3 : 1}
              />
            )}
          </AdvancedMarker>
        );
      })}
    </>
  );
}

function SelectedCard({
  trip,
  placeId,
  onBack,
  onClose,
}: {
  trip: TripDetail;
  placeId: number;
  onBack: () => void;
  onClose: () => void;
}) {
  const place = trip.places.find((p) => p.id === placeId);
  if (!place) return null;

  // 이 place 가 포함된 Day 들
  const inDays: number[] = [];
  trip.days.forEach((d, idx) => {
    if (d.items.some((it) => it.placeId === place.id)) inDays.push(idx + 1);
  });

  return (
    <div
      // bottom 에 safe-area 가산 — fullscreen Dialog 안에서 카드 하단이 iPhone 홈 인디케이터(34px)
      // 에 가리던 문제 해결. left/right 도 landscape safe-inset 회피.
      className="on-overlay absolute rounded-[var(--radius-lg)] bg-[var(--color-overlay)] border border-[var(--color-line-2)] p-3 flex items-center gap-3"
      style={{
        boxShadow: "var(--shadow-float)",
        bottom: "calc(env(safe-area-inset-bottom) + 12px)",
        left: "calc(env(safe-area-inset-left) + 12px)",
        right: "calc(env(safe-area-inset-right) + 12px)",
      }}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          {inDays.length > 0 ? (
            <span className="text-micro font-mono tracking-wider font-bold text-[var(--color-cyan)]">
              DAY {inDays.join(", ")}
            </span>
          ) : (
            <span className="text-micro font-bold text-[var(--color-text-3)] whitespace-nowrap">
              날짜 미정
            </span>
          )}
          <span className="text-body-s font-semibold truncate">
            {placeLabel(place)}
          </span>
        </div>
        {placeSubLabel(place) && (
          <p className="text-micro text-[var(--color-text-3)] truncate mt-0.5">
            {placeSubLabel(place)}
          </p>
        )}
      </div>

      <DirectionsMenu place={place} variant="pill" />
      <IconButton label="Plan 뷰에서 열기" onClick={onBack} size="md">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
          <path
            d="M9 5l-7 7 7 7M22 12H2"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </IconButton>
      <IconButton label="선택 해제" onClick={onClose} size="md">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
          <path
            d="M18 6 6 18M6 6l12 12"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </IconButton>
    </div>
  );
}

// 현재 위치 마커 시각: cyan 점 + 펄스. AdvancedMarker 자식으로 렌더.
// 핀 모양 대신 작은 dot 으로 — 일정 핀(numbered)과 시각적 구분.
function UserLocationDot() {
  return (
    <span
      aria-hidden
      className="block w-3 h-3 rounded-full bg-[var(--color-cyan)]"
      style={{
        boxShadow:
          "0 0 0 3px var(--color-app), 0 0 0 6px color-mix(in oklab, var(--color-cyan) 35%, transparent)",
      }}
    />
  );
}
