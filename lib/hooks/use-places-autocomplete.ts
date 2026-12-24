"use client";

// @vis.gl/react-google-maps 의 useMapsLibrary 로 places 모듈 로드.
// 이전엔 @googlemaps/js-api-loader 를 별도로 썼지만 APIProvider 와 두 개의 loader 가
// google.maps 네임스페이스를 동시에 건드려 "Cannot read properties of undefined
// (reading 'getInstance')" 가 발생. 이제 APIProvider 가 단일 진입점.
import { guessPlaceKind } from "@/lib/place-guess";
import { useMapsLibrary } from "@vis.gl/react-google-maps";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";

// 메뉴·종류 검색 결과 (Text Search) — Details 없이 바로 추가 가능한 정보까지
export type KeywordResult = {
  placeId: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  types: string[] | null;
  rating: number | null;
  ratingCount: number | null;
  openNow: boolean | null;
};

export type AutocompletePrediction = {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
};

export type PlaceDetails = {
  placeId: string;
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  types?: string[] | null;
};

type AutocompleteState = {
  ready: boolean;
  predictions: AutocompletePrediction[];
  loading: boolean;
  error: string | null;
};

// Google Places Autocomplete React hook.
// - AutocompleteSessionToken 으로 Autocomplete 여러 요청 → Details 1번 = 1 세션 과금.
// - Details 필드는 Basic tier 만 요청 (name/formatted_address/geometry/place_id/types).
// - Atmosphere/Contact tier 호출 금지 (요금 tier 상승).
// - 쿼리 디바운스는 호출자 쪽에서 함 (onChange 에서 타이밍 관리).
// 연결이 끊기거나 키가 막히면 Google 이 성공도 실패도 알려 주지 않을 때가 있음 — 전엔 "찾는 중…" 에서 멈춰 있었음
const orNull = <T,>(p: Promise<T | null>, ms = 10_000): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

export function usePlacesAutocomplete(_options?: {
  region?: string;
  language?: string;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  // APIProvider 가 트리에 있어야 함. 없으면 placesLib 는 영원히 null.
  // language/region 은 APIProvider props 로 설정 (트립 디테일에서 ko/KR).
  const placesLib = useMapsLibrary("places");
  const autocompleteServiceRef = useRef<google.maps.places.AutocompleteService | null>(null);
  const placesServiceRef = useRef<google.maps.places.PlacesService | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [state, setState] = useState<AutocompleteState>({
    ready: false,
    predictions: [],
    loading: false,
    error: null,
  });

  useEffect(() => {
    if (!apiKey) {
      setState((s) => ({ ...s, error: "Google Maps API 키 없음 (.env 확인)" }));
      return;
    }
    if (!placesLib) return;
    autocompleteServiceRef.current = new placesLib.AutocompleteService();
    // PlacesService 는 DOM 엘리먼트 필요. 안 보이는 div 사용.
    const div = document.createElement("div");
    placesServiceRef.current = new placesLib.PlacesService(div);
    sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
    setState((s) => ({ ...s, ready: true, error: null }));
  }, [apiKey, placesLib]);

  // bias: 여행지 근처 결과 우선 (lib/search-bias.ts). 편향일 뿐 범위 밖 결과도 나옴.
  // region: 여행지 나라 코드 ("jp") — 지도 전체가 한국(KR) 기준이라 "숙소" 같은 일반 단어엔 한국 결과가 먼저 나왔음
  const seqRef = useRef(0);
  const search = useCallback(async (input: string, bias?: google.maps.LatLngBoundsLiteral | null, region?: string) => {
    if (!autocompleteServiceRef.current || !sessionTokenRef.current) return;
    const mine = ++seqRef.current;
    if (!input.trim()) {
      setState((s) => ({ ...s, predictions: [], loading: false, error: null }));
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await orNull(autocompleteServiceRef.current.getPlacePredictions({
        input,
        sessionToken: sessionTokenRef.current,
        ...(bias ? { locationBias: bias } : {}),
        ...(region ? { region } : {}),
        // 여행 앱 특성상 주소·POI 전부 허용
      }));
      if (!res) throw new Error("검색 응답 없음");
      // 느린 망에선 먼저 친 글자의 답이 나중에 오기도 함 — 마지막 것만
      if (mine !== seqRef.current) return;
      const predictions = (res.predictions ?? []).map((p) => ({
        placeId: p.place_id,
        description: p.description,
        mainText: p.structured_formatting?.main_text ?? p.description,
        secondaryText: p.structured_formatting?.secondary_text ?? "",
      }));
      setState((s) => ({ ...s, predictions, loading: false, error: null }));
    } catch (err) {
      if (mine !== seqRef.current) return;
      setState((s) => ({
        ...s,
        loading: false,
        predictions: [],
        error: err instanceof Error ? err.message : "검색 실패",
      }));
    }
  }, []);

  const clear = useCallback(() => {
    seqRef.current++;
    setState((s) => ({ ...s, predictions: [], loading: false }));
  }, []);

  // 선택된 prediction 을 Place Details 로 끌어옴. 같은 세션 토큰 전달.
  // Details 성공 후 새 세션 토큰 생성 (동일 세션 재사용 방지).
  const getDetails = useCallback(async (placeId: string): Promise<PlaceDetails | null> => {
    if (!placesServiceRef.current || !sessionTokenRef.current) return null;
    const service = placesServiceRef.current;
    const token = sessionTokenRef.current;
    // Basic tier 필드만. Atmosphere·Contact tier 호출 금지 (요금 tier 상승).
    const BASIC_FIELDS = ["name", "formatted_address", "geometry", "place_id", "types"] as const;

    return orNull(new Promise((resolve) => {
      service.getDetails(
        { placeId, sessionToken: token, fields: [...BASIC_FIELDS] },
        (place, status) => {
          if (status !== google.maps.places.PlacesServiceStatus.OK || !place) {
            resolve(null);
            return;
          }
          resolve({
            placeId: place.place_id ?? placeId,
            name: place.name ?? "",
            address: place.formatted_address ?? null,
            lat: place.geometry?.location?.lat() ?? null,
            lng: place.geometry?.location?.lng() ?? null,
            types: place.types ?? null,
          });
          // 다음 세션용 새 토큰
          sessionTokenRef.current = new google.maps.places.AutocompleteSessionToken();
        },
      );
    }));
  }, []);

  // 메뉴·종류로 가게 찾기 ("라멘", "카페", "스시") — Text Search. 자동완성은 가게 이름 위주라
  // 메뉴로는 잘 안 나옴. 근처(center 반경 3km) 또는 여행지 범위에서. 버튼을 눌렀을 때만 호출 (과금).
  // null = 검색 자체가 안 됨(연결 끊김·한도) — '이 근처엔 없음'(빈 목록)과 다름
  const findByKeyword = useCallback(
    (query: string, where: { center?: { lat: number; lng: number }; bounds?: google.maps.LatLngBoundsLiteral | null }) =>
      orNull(new Promise<KeywordResult[] | null>((resolve) => {
        if (!query.trim()) return resolve([]);
        if (!placesServiceRef.current) return resolve(null);
        const req: google.maps.places.TextSearchRequest = { query };
        if (where.center) {
          req.location = where.center;
          req.radius = 3000;
        } else if (where.bounds) {
          req.bounds = where.bounds;
        }
        placesServiceRef.current.textSearch(req, (results, status) => {
          if (status === google.maps.places.PlacesServiceStatus.ZERO_RESULTS) return resolve([]);
          if (status !== google.maps.places.PlacesServiceStatus.OK || !results) return resolve(null);
          resolve(
            results
              .filter((r) => r.place_id && r.geometry?.location && r.business_status !== "CLOSED_PERMANENTLY")
              .slice(0, 15)
              .map((r) => ({
                placeId: r.place_id!,
                name: r.name ?? "",
                address: r.formatted_address ?? null,
                lat: r.geometry!.location!.lat(),
                lng: r.geometry!.location!.lng(),
                types: r.types ?? null,
                rating: r.rating ?? null,
                ratingCount: r.user_ratings_total ?? null,
                // open_now: 검색 결과에 같이 오는 값 (isOpen() 은 시간대 정보가 없으면 실패)
                openNow: r.opening_hours?.open_now ?? null,
              })),
          );
        });
      })),
    [],
  );

  return useMemo(
    () => ({
      ready: state.ready,
      predictions: state.predictions,
      loading: state.loading,
      error: state.error,
      search,
      clear,
      getDetails,
      findByKeyword,
    }),
    [state, search, clear, getDetails, findByKeyword],
  );
}

// Autocomplete 결과 types 배열을 우리 카테고리로 휴리스틱 매핑.
// 100% 정확할 필요 없음. 사용자가 Dialog 에서 조정 가능.
export function inferCategory(types: string[] | null | undefined, name = ""): "food" | "sight" | "cafe" | "stay" | "etc" {
  const byName = guessPlaceKind(name) ?? "etc"; // 구글이 종류를 안 주거나 가게(store)로만 알려 줄 때
  if (!types || types.length === 0) return byName;
  const t = new Set(types);
  if (t.has("cafe")) return "cafe";
  if (t.has("lodging")) return "stay";
  if (t.has("restaurant") || t.has("food") || t.has("bakery") || t.has("bar") || t.has("meal_takeaway") || t.has("meal_delivery")) return "food";
  if (
    t.has("tourist_attraction") ||
    t.has("museum") ||
    t.has("park") ||
    t.has("place_of_worship") ||
    t.has("art_gallery") ||
    t.has("amusement_park") ||
    t.has("zoo") ||
    t.has("aquarium") ||
    // 동네·거리("도톤보리", "아라시야마") — 여행에선 구경하러 가는 곳
    t.has("neighborhood") ||
    t.has("sublocality") ||
    t.has("natural_feature")
  )
    return "sight";
  return byName;
}
