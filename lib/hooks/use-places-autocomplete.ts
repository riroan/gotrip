"use client";

// @googlemaps/js-api-loader v2 functional API. Loader 클래스는 deprecated.
import { setOptions, importLibrary } from "@googlemaps/js-api-loader";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";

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
export function usePlacesAutocomplete(options?: {
  region?: string;
  language?: string;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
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
    let cancelled = false;
    // setOptions 는 idempotent — 여러 hook 호출 시 중복 호출돼도 OK.
    setOptions({
      key: apiKey,
      v: "weekly",
      language: options?.language ?? "ko",
      region: options?.region ?? "KR",
    });
    importLibrary("places")
      .then(() => {
        if (cancelled) return;
        autocompleteServiceRef.current = new google.maps.places.AutocompleteService();
        // PlacesService 는 DOM 엘리먼트 필요. 안 보이는 div 사용.
        const div = document.createElement("div");
        placesServiceRef.current = new google.maps.places.PlacesService(div);
        sessionTokenRef.current = new google.maps.places.AutocompleteSessionToken();
        setState((s) => ({ ...s, ready: true, error: null }));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "Places 로딩 실패";
        setState((s) => ({ ...s, error: msg }));
      });
    return () => {
      cancelled = true;
    };
  }, [apiKey, options?.region, options?.language]);

  const search = useCallback(async (input: string) => {
    if (!autocompleteServiceRef.current || !sessionTokenRef.current) return;
    if (!input.trim()) {
      setState((s) => ({ ...s, predictions: [], loading: false }));
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await autocompleteServiceRef.current.getPlacePredictions({
        input,
        sessionToken: sessionTokenRef.current,
        // 여행 앱 특성상 주소·POI 전부 허용
      });
      const predictions = (res.predictions ?? []).map((p) => ({
        placeId: p.place_id,
        description: p.description,
        mainText: p.structured_formatting?.main_text ?? p.description,
        secondaryText: p.structured_formatting?.secondary_text ?? "",
      }));
      setState((s) => ({ ...s, predictions, loading: false }));
    } catch (err) {
      setState((s) => ({
        ...s,
        loading: false,
        predictions: [],
        error: err instanceof Error ? err.message : "검색 실패",
      }));
    }
  }, []);

  const clear = useCallback(() => {
    setState((s) => ({ ...s, predictions: [] }));
  }, []);

  // 선택된 prediction 을 Place Details 로 끌어옴. 같은 세션 토큰 전달.
  // Details 성공 후 새 세션 토큰 생성 (동일 세션 재사용 방지).
  const getDetails = useCallback(async (placeId: string): Promise<PlaceDetails | null> => {
    if (!placesServiceRef.current || !sessionTokenRef.current) return null;
    const service = placesServiceRef.current;
    const token = sessionTokenRef.current;
    // Basic tier 필드만. Atmosphere·Contact tier 호출 금지 (요금 tier 상승).
    const BASIC_FIELDS = ["name", "formatted_address", "geometry", "place_id", "types"] as const;

    return new Promise((resolve) => {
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
    });
  }, []);

  return useMemo(
    () => ({
      ready: state.ready,
      predictions: state.predictions,
      loading: state.loading,
      error: state.error,
      search,
      clear,
      getDetails,
    }),
    [state, search, clear, getDetails],
  );
}

// Autocomplete 결과 types 배열을 우리 카테고리로 휴리스틱 매핑.
// 100% 정확할 필요 없음. 사용자가 Dialog 에서 조정 가능.
export function inferCategory(types: string[] | null | undefined): "food" | "sight" | "cafe" | "stay" | "etc" {
  if (!types || types.length === 0) return "etc";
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
    t.has("aquarium")
  )
    return "sight";
  return "etc";
}
