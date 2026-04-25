// Google Places autocomplete / details — Next.js 프록시 통해 호출.
// 세션 토큰 한 번 생성 → autocomplete N번 + details 1번 = 1 빌링 세션.
import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "./api";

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

// 단순 UUID-ish 토큰 — Google 은 문자열 형식만 보고 빌링 세션 group 화.
function newSessionToken(): string {
  // crypto.randomUUID 가 RN 에서 항상 있는 건 아니라 가벼운 fallback.
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return "s-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function usePlacesAutocomplete() {
  const sessionRef = useRef<string>(newSessionToken());
  const [predictions, setPredictions] = useState<AutocompletePrediction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqIdRef = useRef(0);

  // 입력 변화 시 220ms 디바운스 후 호출. 같은 input 빠르게 여러 번 들어오면 마지막 결과만 채택.
  const search = useCallback((input: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!input.trim()) {
      setPredictions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const myId = ++reqIdRef.current;
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api<{ predictions: AutocompletePrediction[] }>(
          `/api/places/autocomplete?q=${encodeURIComponent(input)}&token=${sessionRef.current}`,
        );
        if (myId !== reqIdRef.current) return; // 더 새 요청 들어왔으면 무시
        setPredictions(res.predictions ?? []);
        setError(null);
      } catch (e) {
        if (myId !== reqIdRef.current) return;
        setError(e instanceof Error ? e.message : "검색 실패");
        setPredictions([]);
      } finally {
        if (myId === reqIdRef.current) setLoading(false);
      }
    }, 220);
  }, []);

  const clear = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setPredictions([]);
    setLoading(false);
  }, []);

  // 선택 → details. 같은 sessionToken 으로 호출 후 새 토큰 발급.
  const getDetails = useCallback(
    async (placeId: string): Promise<PlaceDetails | null> => {
      try {
        const res = await api<PlaceDetails>(
          `/api/places/details?placeId=${encodeURIComponent(placeId)}&token=${sessionRef.current}`,
        );
        sessionRef.current = newSessionToken();
        return res;
      } catch (e) {
        setError(e instanceof Error ? e.message : "장소 정보 가져오기 실패");
        return null;
      }
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return { predictions, loading, error, search, clear, getDetails };
}

// Google place types → 우리 카테고리 휴리스틱 매핑. 웹 inferCategory 와 동일.
export function inferCategory(
  types: string[] | null | undefined,
): "food" | "sight" | "cafe" | "stay" | "etc" {
  if (!types || types.length === 0) return "etc";
  const t = new Set(types);
  if (t.has("cafe")) return "cafe";
  if (t.has("lodging")) return "stay";
  if (
    t.has("restaurant") ||
    t.has("food") ||
    t.has("bakery") ||
    t.has("bar") ||
    t.has("meal_takeaway") ||
    t.has("meal_delivery")
  )
    return "food";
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
