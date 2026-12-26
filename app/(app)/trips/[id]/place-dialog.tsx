"use client";

// 새 장소를 target Day 에 추가하는 시트.
// 검색 결과 탭 → 즉시 저장 (단일 경로). 카테고리/메모 등 세부 편집은 추가된 row 를
// 다시 탭해 통합 편집 시트(DayItemDialog) 로 진입.
import { guessPlaceKind } from "@/lib/place-guess";
import { nearestWithin, regionOn } from "@/lib/weather-regions";
import { stayHomeOn } from "@/lib/day-hops";
import { nearbyKeywordsFor } from "@/lib/nearby-keywords";
import { CITY_FOOD, foodCityOf, foodName } from "@/lib/city-food";
import { Check, ClipboardPaste, House, Link2, LocateFixed, Plus, Search, Star } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  usePlacesAutocomplete,
  inferCategory,
  type AutocompletePrediction,
  type KeywordResult,
} from "@/lib/hooks/use-places-autocomplete";
import {
  useCreatePlace,
  useLayoutMutation,
  makeOptimisticId,
  tripKey,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { toLayout } from "@/lib/trip-layout";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { searchBias } from "@/lib/search-bias";
import { TZ_REGION } from "@/lib/timezone";
import { formatKm, haversineKm } from "@/lib/geo";
import { extractMapsUrls, looksLikeMapsUrl } from "@/lib/maps-url";
import type { PlaceCreateInput } from "@/lib/schemas/place";

type RecentPlace = {
  name: string;
  alias: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  category: string | null;
  link: string | null;
  googlePlaceId: string | null;
  tripTitle: string;
};
import { useToast } from "@/lib/toast";
import { getHere } from "@/lib/here";
import { placeLabel } from "@/lib/place-label";
import { findPlaces } from "@/lib/trip-search";
import { findSame } from "@/lib/same-place";
import { parseSpot } from "@/lib/trip-helpers";
import { chipClass, Input, DraggableSheet } from "@/components/ui";

const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0;

/** 방금(0.4초 안) 누른 데 이어 또 눌렀는지 */
function tappedTwice(last: { current: number }): boolean {
  const now = Date.now();
  const twice = now - last.current < 400;
  if (!twice) last.current = now;
  return twice;
}

export function PlaceDialog({
  tripId,
  open,
  onOpenChange,
  dayId,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  // null = 날짜 미정 ("가고 싶은 곳") — 장소만 만들고 어느 Day 에도 넣지 않음.
  dayId: number | null;
}) {
  const [query, setQuery] = useState("");
  // 다른 여행 장소는 세 곳만 먼저 — 여덟 줄이 아래 검색 칩을 화면 밖으로 밀어냈음
  const [allRecent, setAllRecent] = useState(false);
  // 추가 중인 prediction placeId — 항목별 spinner / disabled 표시용.
  const [addingId, setAddingId] = useState<string | null>(null);

  const createMut = useCreatePlace(tripId);
  const layoutMut = useLayoutMutation(tripId);
  const qc = useQueryClient();
  const { show } = useToast();

  // target Day 라벨 (토스트·헤더용)
  const cachedTrip = qc.getQueryData<TripDetail>(tripKey(tripId));
  const targetDayLabel = (() => {
    if (dayId == null) return "날짜 미정";
    const day = cachedTrip?.days.find((d) => d.id === dayId);
    return day ? `Day ${day.order + 1}` : "Day";
  })();
  // 이미 이 여행에 있는 장소 (Google place_id 기준) → 검색 결과에 "Day 2 에 있음" 표시.
  // 같은 곳을 두 번 넣는 실수를 막되, 일부러 두 날 가는 경우도 있어 추가 자체는 허용.
  const existingWhere = new Map<string, string>();
  if (cachedTrip) {
    for (const p of cachedTrip.places) {
      if (!p.googlePlaceId) continue;
      const di = cachedTrip.days.findIndex((d) => d.items.some((it) => it.placeId === p.id));
      existingWhere.set(p.googlePlaceId, di >= 0 ? `Day ${di + 1} 에 있음` : "날짜 미정에 있음");
    }
  }

  // 새 Place 를 target Day 의 끝에 DayItem 으로 추가하는 layout 패치.
  // createMut 이후 호출 — qc 에 새 Place 가 invalidate-refetch 되기 전이라도
  // placeId 만 알면 layout 만 갱신해 서버에서 reconcile.
  // 화면에 바로 넣고 저장은 기다리지 않음 — 오프라인이면 저장이 대기열에 머물러 시트의 버튼이 다 잠겼음
  function appendPlaceToTargetDay(placeId: number) {
    const trip = qc.getQueryData<TripDetail>(tripKey(tripId));
    if (!trip || dayId == null) return;
    const item = { id: makeOptimisticId(), placeId, startTime: null, durationMin: null, memo: null, visitedAt: null, rating: null };
    const next = { ...trip, days: trip.days.map((d) => (d.id === dayId ? { ...d, items: [...d.items, { ...item, order: d.items.length }] } : d)) };
    qc.setQueryData<TripDetail>(tripKey(tripId), next);
    layoutMut.mutate(toLayout(next)); // 실패 토스트는 훅이 띄움
  }

  // 이미 담아 둔 곳이면 그걸 그대로 씀 — 새로 만들면 적어 둔 메모·휴무·별점이 안 따라왔음. 처음 보는 곳이면 false.
  // quiet: 여러 개를 한 번에 넣을 때는 부르는 쪽이 한 번에 알림
  function reuse(x: Parameters<typeof findSame>[1], quiet = false): "added" | "already" | false {
    const t = qc.getQueryData<TripDetail>(tripKey(tripId));
    const had = t && findSame(t.places.filter((p) => p.id > 0), x); // 아직 저장 안 끝난 곳(음수 id)은 빼고
    if (!t || !had) return false;
    const day = t.days.find((d) => d.id === dayId);
    if (!day || day.items.some((it) => it.placeId === had.id)) {
      if (!quiet)
        show({
          variant: "info",
          title: day ? `${targetDayLabel} 에 이미 있어` : "이미 담아 둔 곳이야",
          description: placeLabel(had),
          // 아침·저녁 같은 역·카페처럼 하루에 두 번 가기도 함
          action: day && { label: "한 번 더 넣기", onClick: () => appendPlaceToTargetDay(had.id) },
        });
      return "already";
    }
    appendPlaceToTargetDay(had.id);
    if (!quiet) show({ variant: "success", title: `${targetDayLabel} 에 추가됨`, description: `${placeLabel(had)} — 담아 둔 메모 그대로` });
    return "added";
  }

  // 검색 input ref — 시트 열림과 quick add 후 자동 focus.
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { ready, predictions, loading, error, search, clear, getDetails, findByKeyword } =
    usePlacesAutocomplete();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (query.trim()) {
        const t = qc.getQueryData<TripDetail>(tripKey(tripId));
        search(query, t ? searchBias(t.places, t.timezone, t.title) : null, t ? TZ_REGION[t.timezone]?.[1] : undefined);
      }
      else clear();
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, ready, search, clear, qc, tripId]);

  // 검색 결과 탭 → form 입력 단계 생략하고 즉시 저장. 시트는 유지하여 연속 추가 가능.
  const quickAddFromPrediction = useCallback(
    async (p: AutocompletePrediction) => {
      if (addingId) return; // 중복 방지
      if (reuse({ name: "", googlePlaceId: p.placeId })) {
        setQuery("");
        clear();
        return;
      }
      setAddingId(p.placeId);
      try {
        const details = await getDetails(p.placeId);
        if (!details) {
          show({ variant: "error", title: "장소 정보를 못 가져왔어", description: "연결을 확인하고 다시 눌러 줘" });
          return;
        }
        // 주소를 붙여 넣어 찾으면 Google 이 우편번호("810-0005")를 이름으로 줌 → 내가 친 글자를 이름으로
        const postalOnly = /^〒?\s?\d{3}-?\d{4}$/.test((details.name || p.mainText).trim());
        const inferredName = (postalOnly && query.trim().slice(0, 100)) || details.name || p.mainText;
        // dayId 를 함께 보내 서버가 한 요청에서 그 Day 끝에 넣음. 응답을 기다리지 않음 — 오프라인이면
        // 대기열에 남고 화면엔 임시로 바로 보임 (예전엔 오프라인에서 여기서 멈춰 일정에 안 들어갔음)
        createMut.mutate({
          dayId: dayId ?? null,
          name: inferredName,
          // 일본 번지 주소는 한국어로 요청해도 로마자("1-chōme-7-22 Dōtonbori, Chuo Ward…")로 옴 →
          // 그럴 땐 검색 결과에 보였던 한글 주소("오사카부 오사카시 주오구 도톤보리 1 Chome−7−22")를 저장
          address:
            (details.address && count(details.address, /[A-Za-zÀ-ɏ]/g) > count(details.address, /[가-힣]/g) && /[가-힣]/.test(p.secondaryText)
              ? p.secondaryText
              : details.address) ||
            p.secondaryText ||
            null,
          lat: details.lat ?? null,
          lng: details.lng ?? null,
          category: inferCategory(details.types, details.name),
          link: null,
          notes: null,
          googlePlaceId: details.placeId,
        });
        show({
          variant: "success",
          title: dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`,
          description: inferredName,
        });
        setQuery("");
        clear();
        // 다음 검색 바로 가능하게 input 다시 focus.
        searchInputRef.current?.focus();
      } catch {
        /* useCreatePlace onError 가 토스트 처리 */
      } finally {
        setAddingId(null);
      }
    },
    // appendPlaceToTargetDay 는 closure 로 dayId/qc 참조
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [addingId, getDetails, createMut, show, clear, dayId, query],
  );

  // ---- 메뉴·종류로 가게 찾기 (Text Search) ----
  // 기준 위치: 이 날 담긴 장소들의 중심(있으면) → 여행지 범위. "내 위치 주변" 은 GPS.
  const dayCenter = (() => {
    const t = cachedTrip;
    const day = t?.days.find((d) => d.id === dayId);
    if (!t || !day) return null;
    const byId = new Map(t.places.map((p) => [p.id, p]));
    const pts = day.items
      .map((it) => byId.get(it.placeId))
      .filter((p): p is NonNullable<typeof p> => p?.lat != null && p?.lng != null);
    if (pts.length === 0) return null;
    return {
      lat: pts.reduce((a, p) => a + p.lat!, 0) / pts.length,
      lng: pts.reduce((a, p) => a + p.lng!, 0) / pts.length,
    };
  })();
  const [kw, setKw] = useState<{
    query: string;
    label: string;
    center: { lat: number; lng: number } | null;
    results: KeywordResult[];
  } | null>(null);
  const [kwLoading, setKwLoading] = useState(false);
  // 숙소(종류 '숙소', 좌표 있음) — 한 달 살기처럼 한곳에 오래 머물면 "숙소 주변" 검색이 가장 자주 씀
  // 도쿄+교토처럼 숙소가 여럿이면 이 날 있는 지역의 숙소
  const stays = cachedTrip?.places.filter((p) => p.category === "stay" && p.lat != null && p.lng != null) ?? [];
  const dayDate = cachedTrip?.days.find((d) => d.id === dayId)?.date.slice(0, 10);
  const stayRef = dayCenter ?? (cachedTrip && dayDate ? regionOn(cachedTrip, dayDate) : null);
  // 그날 밤 묵는 숙소(예약 기준)가 가장 정확 — 이동하는 날엔 그날 장소의 중심이 떠나는 도시일 수 있음
  const stayPlace = (cachedTrip && dayDate ? stayHomeOn(cachedTrip, dayDate) : undefined) ?? nearestWithin(stayRef, stays, 80) ?? stays[0] ?? null;
  // 이 날 있는 곳 — "다시 가기"에서 다른 도시 장소를 빼는 기준
  const hereRef = stayPlace ?? stayRef;
  const foodCity = cachedTrip ? foodCityOf(cachedTrip.title, cachedTrip.places, dayCenter) : null;
  // 먹어 볼 것 칩으로 넣은 일본어가 무슨 음식인지
  const picked = foodCity ? CITY_FOOD[foodCity].find((f) => f.local === query.trim()) : undefined;
  async function runKeywordSearch(where: "area" | "me" | "stay") {
    const q = query.trim();
    if (!q) return;
    setKwLoading(true);
    try {
      let center: { lat: number; lng: number } | null = null;
      let label = "여행지 근처";
      if (where === "me") {
        center = await getHere();
        if (!center) {
          show({ variant: "error", title: "위치를 못 가져왔어", description: "위치 권한을 확인해줘" });
          return;
        }
        label = "내 위치 주변";
      } else if (where === "stay" && stayPlace) {
        center = { lat: stayPlace.lat!, lng: stayPlace.lng! };
        label = "숙소 주변";
      } else if (dayCenter) {
        center = dayCenter;
        label = "이 날 장소 주변";
      }
      const t = cachedTrip;
      const results = await findByKeyword(q, {
        center: center ?? undefined,
        bounds: center ? null : t ? searchBias(t.places, t.timezone, t.title) : null,
      });
      if (!results) {
        show({ variant: "error", title: "찾지 못했어", description: "인터넷 연결을 확인하고 다시 눌러 줘" });
        return;
      }
      setKw({ query: q, label, center, results });
    } finally {
      setKwLoading(false);
    }
  }
  // 저장을 기다리지 않아 버튼이 안 잠김 — 두 번 톡톡 누르면 두 곳(또는 밑의 다음 곳)이 들어갔음
  const lastAddRef = useRef(0);
  async function addKeywordResult(r: KeywordResult) {
    if (addingId || tappedTwice(lastAddRef)) return;
    if (reuse({ name: r.name, googlePlaceId: r.placeId, lat: r.lat, lng: r.lng })) return;
    setAddingId(r.placeId);
    try {
      // dayId 를 함께 보내 서버가 한 요청에서 그 Day 끝에 넣음. 응답을 기다리지 않음 — 오프라인이면
        // 대기열에 남고 화면엔 임시로 바로 보임 (예전엔 오프라인에서 여기서 멈춰 일정에 안 들어갔음)
        createMut.mutate({
          dayId: dayId ?? null,
        name: r.name,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
        category: inferCategory(r.types, r.name),
        link: null,
        notes: null,
        googlePlaceId: r.placeId,
      });
      show({
        variant: "success",
        title: dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`,
        description: r.name,
      });
    } catch {
      /* useCreatePlace onError 가 토스트 처리 */
    } finally {
      setAddingId(null);
    }
  }

  // ---- 이 여행에서 다시 가기 (검색어가 비었을 때) ----
  // 한 달 살기면 같은 슈퍼·카페·온천에 여러 번 감. 다시 검색해 새로 만들면 메모(휴무 요일 등)가 안 따라오고
  // Places 요금도 듦 → 이미 있는 장소를 이 Day 에 그대로 한 번 더. 자주 간 곳 먼저, 이 Day 에 이미 있으면 제외.
  const againSuggestions = (() => {
    const t = cachedTrip;
    if (!t || dayId == null) return [];
    const inDay = new Set(t.days.find((d) => d.id === dayId)?.items.map((it) => it.placeId));
    const count = new Map<number, number>();
    for (const d of t.days) for (const it of d.items) count.set(it.placeId, (count.get(it.placeId) ?? 0) + 1);
    return t.places
      // 여러 도시를 도는 여행 — 오사카 날에 후쿠오카 호텔·히로시마를 권하지 않게 (80km 밖은 제외, 위치 모르는 곳은 둠)
      .filter((p) => !inDay.has(p.id) && count.has(p.id) && !(hereRef && p.lat != null && p.lng != null && (haversineKm(hereRef, p) ?? 0) > 80))
      .sort((a, b) => count.get(b.id)! - count.get(a.id)!)
      .slice(0, 8);
  })();
  // 저장해 둔 곳부터 — 구글에서 또 찾아 새로 만들면 메모(휴무·영업시간)가 안 따라오고, 오프라인이면 아예 못 찾음
  const savedHits =
    cachedTrip && dayId != null && query.trim().length >= 2 && !looksLikeMapsUrl(query)
      ? findPlaces(cachedTrip, query).slice(0, 4)
      : [];
  const inThisDay = new Set(cachedTrip?.days.find((d) => d.id === dayId)?.items.map((it) => it.placeId));
  function addAgain(placeId: number, label: string) {
    if (addingId || tappedTwice(lastAddRef)) return;
    appendPlaceToTargetDay(placeId);
    show({ variant: "success", title: `${targetDayLabel} 에 추가됨`, description: label });
  }

  // ---- 지난 여행에서 담은 장소 (검색어가 비었을 때 제안) ----
  // 재방문 도시에서 Google 검색 없이 바로 추가 (API 비용 0). 여행 범위 밖·이미 있는 장소는 제외.
  const recentQ = useQuery({
    queryKey: ["recent-places", tripId],
    queryFn: async () => {
      const res = await fetch(`/api/places/recent?tripId=${tripId}`);
      if (!res.ok) throw new Error("recent failed");
      return (await res.json()) as RecentPlace[];
    },
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const recentSuggestions = (() => {
    const t = cachedTrip;
    if (!recentQ.data || !t) return [];
    const bias = searchBias(t.places, t.timezone, t.title);
    const have = new Set(t.places.map((p) => p.googlePlaceId).filter(Boolean));
    const haveName = new Set(t.places.map((p) => `${p.name}|${p.address ?? ""}`));
    return recentQ.data
      .filter((r) => !(r.googlePlaceId && have.has(r.googlePlaceId)))
      .filter((r) => !haveName.has(`${r.name}|${r.address ?? ""}`))
      .filter((r) =>
        !bias || r.lat == null || r.lng == null
          ? !bias // 범위를 모르면 전부, 좌표 없는 장소는 범위가 있을 때 제외
          : r.lat <= bias.north && r.lat >= bias.south && r.lng <= bias.east && r.lng >= bias.west,
      )
      .slice(0, 8);
  })();
  async function addFromRecent(r: RecentPlace) {
    if (addingId || tappedTwice(lastAddRef)) return;
    const key = `recent-${r.googlePlaceId ?? r.name}`;
    setAddingId(key);
    try {
      // dayId 를 함께 보내 서버가 한 요청에서 그 Day 끝에 넣음. 응답을 기다리지 않음 — 오프라인이면
        // 대기열에 남고 화면엔 임시로 바로 보임 (예전엔 오프라인에서 여기서 멈춰 일정에 안 들어갔음)
        createMut.mutate({
          dayId: dayId ?? null,
        name: r.name,
        alias: r.alias,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
        category: (r.category as PlaceCreateInput["category"]) ?? null,
        link: r.link,
        notes: null,
        googlePlaceId: r.googlePlaceId,
      });
      show({
        variant: "success",
        title: dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`,
        description: r.alias?.trim() || r.name,
      });
    } catch {
      /* useCreatePlace onError 가 토스트 처리 */
    } finally {
      setAddingId(null);
    }
  }

  // 이름만으로 추가 — 구글 검색이 안 될 때(오프라인·지하철·지도 서비스 장애) 혹은 검색에 안 나오는
  // 작은 가게. 위치는 나중에 장소 편집에서 지도 링크로 채울 수 있음.
  // atHere: 지금 서 있는 가게면 GPS 위치까지 (인터넷 없이도 됨)
  async function addByNameOnly(atHere = false) {
    const name = query.trim();
    if (!name || addingId) return;
    setAddingId(atHere ? "name-here" : "name-only");
    try {
      const here = atHere ? await getHere({ precise: true }) : null;
      if (atHere && !here) {
        show({ variant: "error", title: "위치를 못 잡았어", description: "위치 권한을 켜거나 이름만으로 넣어 줘" });
        return;
      }
      // dayId 를 함께 보내 서버가 한 요청에서 그 Day 끝에 넣음. 응답을 기다리지 않음 — 오프라인이면
        // 대기열에 남고 화면엔 임시로 바로 보임 (예전엔 오프라인에서 여기서 멈춰 일정에 안 들어갔음)
        createMut.mutate({
          dayId: dayId ?? null,
        name,
        address: null,
        lat: here?.lat ?? null,
        lng: here?.lng ?? null,
        category: guessPlaceKind(name),
        link: null,
        notes: null,
        googlePlaceId: null,
      });
      show({
        variant: "success",
        title: dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`,
        description: here ? `${name} · 지금 있는 곳` : `${name} · 위치 없이`,
      });
      setQuery("");
      clear();
      searchInputRef.current?.focus();
    } catch {
      /* useCreatePlace onError 가 토스트 처리 */
    } finally {
      setAddingId(null);
    }
  }

  // ---- 구글 지도 링크 붙여넣기로 추가 (Places API 비용 0) ----
  const isMapsLink = looksLikeMapsUrl(query);
  // 여러 링크를 한 번에 (구글 지도 '저장한 장소' 에서 몇 개씩 복사해 오는 한 달 살기 준비) — 서버 제한(10분 30번) 안에서 차례로
  const allMapsUrls = extractMapsUrls(query);
  const mapsUrls = allMapsUrls.slice(0, 20);
  async function addManyFromMapsLinks() {
    if (addingId) return;
    setAddingId("maps-link");
    let ok = 0;
    const bad: string[] = [];
    let already = 0;
    try {
      for (const url of mapsUrls) {
        const res = await fetch("/api/places/from-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url }),
        }).catch(() => null);
        if (res?.status === 429) break;
        const data = res?.ok
          ? ((await res.json().catch(() => null)) as { name: string | null; address?: string; lat: number | null; lng: number | null; url: string } | null)
          : null;
        if (!data) {
          bad.push(url);
          continue;
        }
        const had = reuse({ name: data.name ?? "", link: data.url, lat: data.lat, lng: data.lng }, true);
        if (had) {
          if (had === "added") ok++;
          else already++;
          continue;
        }
        createMut.mutate({
          dayId: dayId ?? null,
          name: data.name ?? "지도에서 가져온 장소",
          address: data.address ?? null,
          lat: data.lat,
          lng: data.lng,
          category: guessPlaceKind(data.name ?? ""),
          link: data.url,
          notes: null,
          googlePlaceId: null,
        });
        ok++;
      }
      // 한 번에 못 넣은 링크는 입력칸에 남겨 이어서
      const rest = allMapsUrls.slice(ok + bad.length + already);
      const waiting = ok + bad.length + already < mapsUrls.length;
      show({
        variant: ok > 0 ? "success" : already > 0 ? "info" : "error",
        title: ok > 0 ? `${ok}곳 ${dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`}` : already > 0 ? `${bad.length + rest.length === 0 ? "모두" : `${already}곳은`} 이미 담아 둔 곳이야` : "링크에서 장소를 못 찾았어",
        description: [ok > 0 && already > 0 && `${already}곳은 이미 있음`, bad.length > 0 && `${bad.length}개는 못 읽어서 남겨 둠`, rest.length > 0 && `남은 ${rest.length}개는 ${waiting ? "몇 분 뒤 " : ""}다시 눌러 줘`].filter(Boolean).join(" · ") || undefined,
      });
      if (ok + already > 0) {
        setQuery([...bad, ...rest].join(" "));
        clear();
      }
    } finally {
      setAddingId(null);
    }
  }
  async function addFromMapsLink() {
    if (mapsUrls.length > 1) return addManyFromMapsLinks();
    if (addingId) return;
    setAddingId("maps-link");
    try {
      const res = await fetch("/api/places/from-url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: query }),
      });
      const data = (await res.json().catch(() => null)) as
        | { name: string | null; address?: string; lat: number | null; lng: number | null; url: string; error?: string }
        | null;
      if (!res.ok || !data || data.error) {
        show(
          res.status === 429
            ? { variant: "error", title: "링크를 너무 많이 불러왔어", description: "몇 분 뒤에 다시 해줘" }
            : { variant: "error", title: "링크에서 장소를 못 찾았어", description: "장소 페이지의 공유 링크인지 확인해줘" },
        );
        return;
      }
      if (reuse({ name: data.name ?? "", link: data.url, lat: data.lat, lng: data.lng })) {
        setQuery("");
        clear();
        return;
      }
      const name = data.name ?? "지도에서 가져온 장소";
      // dayId 를 함께 보내 서버가 한 요청에서 그 Day 끝에 넣음. 응답을 기다리지 않음 — 오프라인이면
        // 대기열에 남고 화면엔 임시로 바로 보임 (예전엔 오프라인에서 여기서 멈춰 일정에 안 들어갔음)
        createMut.mutate({
          dayId: dayId ?? null,
        name,
        address: data.address ?? null,
        lat: data.lat,
        lng: data.lng,
        category: guessPlaceKind(name),
        link: data.url,
        notes: null,
        googlePlaceId: null,
      });
      show({
        variant: "success",
        title: dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`,
        description: name,
      });
      setQuery("");
      clear();
    } catch {
      show({ variant: "error", title: "링크에서 추가 실패", description: "연결 상태를 확인해줘" });
    } finally {
      setAddingId(null);
    }
  }

  // 시트가 열리는 순간 검색어 초기화 (렌더 중 조정 패턴 — effect 안 setState 회피).
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setQuery("");
  }

  useEffect(() => {
    if (!open) return;
    clear();
    // 시트 진입 모션 끝난 뒤 검색창 focus → 즉시 입력 가능.
    // iOS Safari 는 user gesture 외 focus 시 키보드를 띄우지 않지만
    // 데스크탑/Android 에선 흐름 단축됨.
    const t = setTimeout(() => searchInputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [open, clear]);

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      tall
      title={dayId == null ? "가고 싶은 곳 모아두기" : `${targetDayLabel} 에 장소 추가`}
      description={
        dayId == null
          ? "날짜는 나중에 — 일정 탭 위쪽 목록에서 Day 로 보내기"
          : "검색 결과를 탭하면 즉시 추가됨"
      }
    >
      <div className="mt-4">
        <div className="relative">
          <Input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              ready ? "장소·주소 검색, 지도 링크" : (error ?? "장소 이름, 지도 링크")
            }
            // Places 가 안 떠도(키·쿼터 문제) 구글 지도 링크 붙여넣기는 가능하게 입력은 열어 둠
            autoComplete="off"
            enterKeyHint="search"
            className="pr-10"
          />
          {!query && typeof navigator !== "undefined" && navigator.clipboard?.readText && (
            // 구글 지도 앱 '공유 → 링크 복사' 후 한 번에 — 입력칸 길게 눌러 붙여넣기보다 쉬움 (iOS 는 붙여넣기 확인 말풍선)
            <button
              type="button"
              onClick={async () => {
                try {
                  const t = (await navigator.clipboard.readText()).trim();
                  // 타베로그·블로그에서 복사한 글은 링크를 떼고 이름으로 검색
                  if (t) setQuery(looksLikeMapsUrl(t) ? t.slice(0, 10_000) : (/https?:/.test(t) && parseSpot({ spot: "1", text: t })?.name) || t.slice(0, 500));
                } catch {
                  show({ variant: "info", title: "붙여넣기가 막혀 있어", description: "입력칸을 길게 눌러 붙여넣어 줘" });
                }
              }}
              aria-label="복사한 링크·주소 붙여넣기"
              className="pressable tap-target absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
            >
              <ClipboardPaste aria-hidden className="w-4 h-4" />
            </button>
          )}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                clear();
                searchInputRef.current?.focus();
              }}
              aria-label="검색어 지우기"
              className="pressable tap-target absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
        {savedHits.length > 0 && (
          <div className="mt-2">
            <div className="text-micro font-semibold text-[var(--color-text-2)] mb-1.5">저장해 둔 곳</div>
            <ul className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
              {savedHits.map((h) => (
                <li key={h.placeId}>
                  <button
                    type="button"
                    onClick={() => addAgain(h.placeId, h.title)}
                    // 넣은 뒤에도 줄은 그대로 — 사라지면 아래 버튼이 손가락 밑으로 올라왔음
                    disabled={addingId !== null || inThisDay.has(h.placeId)}
                    aria-label={inThisDay.has(h.placeId) ? `${h.title} — ${targetDayLabel} 에 있음` : `${h.title} ${targetDayLabel} 에 추가`}
                    className="pressable w-full text-left px-3 py-2.5 min-h-[56px] flex items-center gap-3"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline gap-2 min-w-0">
                        <span className="font-medium text-body-s leading-tight truncate">{h.title}</span>
                        <span className={cn("shrink-0 text-micro tabular-nums", h.visited ? "text-[var(--color-cyan)]" : "text-[var(--color-text-3)]")}>
                          {h.days.length === 0 ? "날짜 미정" : `${h.visited ? "다녀옴 " : ""}D${h.days.slice(0, 3).join("·")}${h.days.length > 3 ? "…" : ""}`}
                        </span>
                      </span>
                      {h.sub && <span className="block text-micro text-[var(--color-text-3)] truncate mt-0.5">{h.sub}</span>}
                    </span>
                    <span aria-hidden className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--color-elevated)] text-[var(--color-cyan)]">
                      {inThisDay.has(h.placeId) ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* 원문 오류("Cannot read properties…")는 사람이 읽을 말이 아님 — 무슨 상황이고 뭘 하면 되는지 */}
        {(error || (!ready && query.trim() && !isMapsLink)) && (
          <p className="text-micro text-[var(--color-text-2)] mt-1.5">
            장소 검색이 지금 안 돼 (인터넷 연결이나 지도 서비스 문제). 아래에서 이름만으로 넣거나, 구글 지도 앱의 공유 링크를 붙여넣어도 돼.
          </p>
        )}
        {loading && query && predictions.length === 0 && (
          <p className="text-micro text-[var(--color-text-3)] mt-1.5">
            검색 중…
          </p>
        )}
        {isMapsLink && (
          <button
            type="button"
            onClick={addFromMapsLink}
            disabled={addingId !== null}
            className="pressable mt-2 w-full h-11 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] text-body-s font-semibold disabled:opacity-60"
          >
            {addingId === "maps-link" ? "링크 읽는 중…" : <><Link2 aria-hidden className="inline w-4 h-4 mr-1 align-[-0.15em]" />{mapsUrls.length > 1 ? `지도 링크 ${mapsUrls.length}개 한 번에 추가` : "지도 링크에서 장소 추가"}</>}
          </button>
        )}
        {!query.trim() && recentSuggestions.length > 0 && (
          <div className="mt-3">
            <div className="text-micro font-semibold text-[var(--color-text-3)] mb-1.5">
              다른 여행에서 담은 곳
            </div>
            <ul className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
              {(allRecent ? recentSuggestions : recentSuggestions.slice(0, 3)).map((r) => {
                const key = `recent-${r.googlePlaceId ?? r.name}`;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => addFromRecent(r)}
                      disabled={addingId !== null}
                      aria-label={`${r.alias?.trim() || r.name} 추가`}
                      className="pressable w-full text-left px-3 py-2.5 min-h-[52px] flex items-center gap-3 hover:bg-[var(--color-elevated)] disabled:opacity-60"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-body-s truncate">
                          {r.alias?.trim() || r.name}
                        </div>
                        <div className="text-micro text-[var(--color-text-3)] truncate">
                          {r.tripTitle}
                          {r.address ? ` · ${r.address}` : ""}
                        </div>
                      </div>
                      <span aria-hidden className="shrink-0 text-[var(--color-cyan)] text-lg leading-none">
                        {addingId === key ? "…" : "+"}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!allRecent && recentSuggestions.length > 3 && (
                <li>
                  <button type="button" onClick={() => setAllRecent(true)} className="pressable w-full h-11 text-caption text-[var(--color-cyan)]">
                    {recentSuggestions.length - 3}곳 더 보기
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
        {savedHits.length > 0 && predictions.length > 0 && <div className="mt-3 text-micro font-semibold text-[var(--color-text-2)]">구글에서 찾은 곳</div>}
        {predictions.length > 0 && (
          <ul className="mt-2 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
            {predictions.map((p) => {
              const isAdding = addingId === p.placeId;
              const isAnyAdding = addingId !== null;
              return (
                <li key={p.placeId}>
                  <button
                    type="button"
                    onClick={() => quickAddFromPrediction(p)}
                    disabled={isAnyAdding}
                    className={cn(
                      "pressable w-full text-left px-3 py-3 min-h-[56px]",
                      "flex items-center gap-3 transition",
                      "hover:bg-[var(--color-elevated)] active:bg-[var(--color-elevated)]",
                      "disabled:opacity-60 disabled:cursor-not-allowed",
                    )}
                    aria-label={`${p.mainText} ${targetDayLabel} 에 추가`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-medium text-body-s leading-tight truncate">
                          {p.mainText}
                        </span>
                        {existingWhere.has(p.placeId) && (
                          <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">
                            {existingWhere.get(p.placeId)}
                          </span>
                        )}
                      </div>
                      <div className="text-micro text-[var(--color-text-3)] truncate mt-0.5">
                        {p.secondaryText}
                      </div>
                    </div>
                    <span
                      aria-hidden
                      className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--color-elevated)] text-[var(--color-cyan)]"
                    >
                      {isAdding ? (
                        <svg
                          viewBox="0 0 24 24"
                          className="w-4 h-4 animate-spin"
                          fill="none"
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="9"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeOpacity="0.25"
                          />
                          <path
                            d="M21 12a9 9 0 0 1-9 9"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          className="w-4 h-4"
                        >
                          <path
                            d="M12 5v14M5 12h14"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {!query.trim() && againSuggestions.length > 0 && (
          <div className="mt-2">
            <div className="text-micro font-semibold text-[var(--color-text-2)] mb-1.5">이 여행에서 다시 가기</div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="이 여행 장소 다시 넣기">
              {againSuggestions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addAgain(p.id, placeLabel(p))}
                  disabled={addingId !== null}
                  className={cn(chipClass(false), "max-w-[12rem] truncate disabled:opacity-60")}
                >
                  + {placeLabel(p)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 그 도시에서 먹어 볼 것 — 일본어로 넣어야 가게가 잘 나와서 검색어는 일본어로 */}
        {ready && query.trim().length === 0 && foodCity && (
          <div className="mt-3">
            <div className="text-micro font-semibold text-[var(--color-text-2)] mb-1.5">{foodCity === "나하" ? "오키나와" : foodCity}에서 먹어 볼 것</div>
            <div className="-mx-5 px-5 flex gap-1.5 overflow-x-auto scrollbar-hidden" role="group" aria-label="먹어 볼 것으로 찾기">
              {CITY_FOOD[foodCity].map((f) => (
                <button
                  key={f.local}
                  type="button"
                  onClick={() => {
                    setQuery(f.local);
                    setKw(null);
                  }}
                  className={chipClass(false, "shrink-0")}
                >
                  {foodName(f)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 검색어가 비어 있을 때: 종류 칩 — 누르면 검색어로 들어가고 아래 '가게 찾기'가 뜸 */}
        {ready && query.trim().length === 0 && (
          <div className="mt-2">
            <div className="text-micro font-semibold text-[var(--color-text-2)] mb-1.5">근처에서 찾기</div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="종류로 찾기">
              {nearbyKeywordsFor(cachedTrip?.timezone ?? "").map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setQuery(k);
                    setKw(null);
                  }}
                  className={chipClass(false)}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 메뉴·종류로 가게 찾기 — "라멘", "스시", "카페" 처럼 가게 이름이 아닌 걸 입력했을 때 */}
        {ready && query.trim().length >= 2 && !isMapsLink && (
          <div className="mt-2">
            {picked && <p className="mb-2 text-caption text-[var(--color-text-2)]">{picked.ko}</p>}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => runKeywordSearch("area")}
                disabled={kwLoading}
                className="pressable tap-target inline-flex items-center gap-1.5 max-w-full min-w-0 px-3 h-9 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-caption font-semibold whitespace-nowrap disabled:opacity-50"
              >
                <Search aria-hidden className="shrink-0 w-4 h-4" />
                {/* 긴 검색어는 말줄임 — 예전엔 글자 단위로 줄이 깨져 칩이 세 줄이 됐음 */}
                <span className="min-w-0 truncate">&lsquo;{query.trim()}&rsquo;</span>
                <span className="shrink-0">가게 찾기</span>
                <span className="shrink-0 font-normal text-[var(--color-text-3)]">
                  {dayCenter ? "· 이 날 장소 주변" : "· 여행지 근처"}
                </span>
              </button>
              {stayPlace && (
                <button
                  type="button"
                  onClick={() => runKeywordSearch("stay")}
                  disabled={kwLoading}
                  className="pressable tap-target px-2.5 h-9 rounded-[var(--radius-pill)] border border-[var(--color-line-2)] text-caption text-[var(--color-text-2)] disabled:opacity-50"
                >
                  <House aria-hidden className="inline w-4 h-4 mr-1 align-[-0.15em]" />숙소 주변
                </button>
              )}
              <button
                type="button"
                onClick={() => runKeywordSearch("me")}
                disabled={kwLoading}
                className="pressable tap-target px-2.5 h-9 rounded-[var(--radius-pill)] border border-[var(--color-line-2)] text-caption text-[var(--color-text-2)] disabled:opacity-50"
              >
                <LocateFixed aria-hidden className="inline w-4 h-4 mr-1 align-[-0.15em]" />내 위치 주변
              </button>
            </div>
            {kwLoading && <p className="mt-2 text-micro text-[var(--color-text-3)]">찾는 중…</p>}
            {kw && !kwLoading && (
              <div className="mt-2">
                <div className="text-micro font-semibold text-[var(--color-text-3)] mb-1.5">
                  {kw.label} &lsquo;{kw.query}&rsquo; {kw.results.length > 0 ? `${kw.results.length}곳` : "— 결과 없음"}
                </div>
                {kw.results.length > 0 && (
                  <ul className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
                    {kw.results.map((r) => {
                      const km = kw.center ? haversineKm(kw.center, r) : null;
                      return (
                        <li key={r.placeId}>
                          <button
                            type="button"
                            onClick={() => addKeywordResult(r)}
                            disabled={addingId !== null}
                            aria-label={`${r.name} ${targetDayLabel} 에 추가`}
                            className="pressable w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-[var(--color-elevated)] disabled:opacity-60"
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-baseline gap-2 min-w-0">
                                <span className="truncate text-body-s font-medium">{r.name}</span>
                                {existingWhere.has(r.placeId) && (
                                  <span className="shrink-0 text-micro font-semibold text-[var(--color-amber)]">
                                    {existingWhere.get(r.placeId)}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-micro text-[var(--color-text-3)] min-w-0">
                                {r.rating != null && (
                                  <span className="shrink-0 text-[var(--color-amber)] tabular-nums">
                                    <Star aria-hidden className="inline w-3 h-3 fill-current align-[-0.1em] text-[var(--color-amber)]" />
                                    {r.rating.toFixed(1)}
                                    {r.ratingCount != null && (
                                      <span className="text-[var(--color-text-3)]"> ({r.ratingCount.toLocaleString("ko-KR")})</span>
                                    )}
                                  </span>
                                )}
                                {r.openNow != null && (
                                  <span className={cn("shrink-0", r.openNow ? "text-[var(--color-ok)]" : "text-[var(--color-text-4)]")}>
                                    {r.openNow ? "영업 중" : "영업 전·종료"}
                                  </span>
                                )}
                                {km != null && <span className="shrink-0 tabular-nums">{formatKm(km)}</span>}
                                <span className="truncate">{r.address}</span>
                              </div>
                            </div>
                            <span aria-hidden className="shrink-0 text-[var(--color-cyan)] text-lg leading-none">
                              {addingId === r.placeId ? "…" : "+"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* 마지막 수단 — 검색에 안 나오는 곳·오프라인. 검색이 안 될 땐 눈에 띄게, 될 땐 작은 링크 */}
        {query.trim() && !isMapsLink && (
          <button
            type="button"
            onClick={() => addByNameOnly()}
            disabled={addingId !== null}
            className={cn(
              "pressable mt-3 inline-flex items-center gap-1.5 max-w-full disabled:opacity-60",
              error || !ready
                ? "w-full justify-center h-11 px-4 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] text-body-s font-semibold"
                : "tap-target text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]",
            )}
          >
            <Plus aria-hidden className="shrink-0 w-4 h-4" />
            <span className="min-w-0 truncate">&lsquo;{query.trim()}&rsquo;</span>
            <span className="shrink-0">{addingId === "name-only" ? "넣는 중…" : error || !ready ? "이름만으로 넣기" : "이름만으로 넣기 (위치 없이)"}</span>
          </button>
        )}
        {query.trim() && !isMapsLink && (
          <button
            type="button"
            onClick={() => addByNameOnly(true)}
            disabled={addingId !== null}
            className="pressable tap-target mt-3 flex items-center gap-1.5 text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)] disabled:opacity-60"
          >
            <LocateFixed aria-hidden className="shrink-0 w-4 h-4" />
            {addingId === "name-here" ? "위치 잡는 중…" : "지금 있는 곳에 이 이름으로 저장"}
          </button>
        )}

        {ready && !query && predictions.length === 0 && (
          <p className="text-micro text-[var(--color-text-4)] mt-2 leading-relaxed">
            예: 이노다 커피, Kyoto Tower, 강남역 · 라멘·스시처럼 메뉴로도 찾을 수 있어
          </p>
        )}
      </div>
    </DraggableSheet>
  );
}
