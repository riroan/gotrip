"use client";

// 브라우저 Geolocation API 래퍼.
// - Today 탭 활성 시점에 1회 getCurrentPosition + refresh() 수동 재요청.
// - watchPosition 안 씀 (iOS PWA 백그라운드 + 배터리 비용 고려).
// - 권한 거부 / 미지원 시 조용히 status 만 바뀜 (UI 침묵, 의도된 minimal v1).
// - HTTPS 필수 (iOS Safari) — localhost 는 OK, LAN IP 는 안 통함.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

export type GeolocationPosition = {
  lat: number;
  lng: number;
  accuracy: number; // meters
};

// denied = 권한 거부(사용자가 설정에서 켜야 함), unavailable = 신호·시간 초과(재시도로 해결 가능)
export type GeolocationStatus = "pending" | "ok" | "denied" | "unavailable" | "unsupported";

export type GeolocationState = {
  status: GeolocationStatus;
  position: GeolocationPosition | null;
  refresh: () => void;
};

export function useGeolocation(active: boolean): GeolocationState {
  const [status, setStatus] = useState<GeolocationStatus>("pending");
  const [position, setPosition] = useState<GeolocationPosition | null>(null);
  const [tick, setTick] = useState(0);
  const askedAt = useRef(0);
  const foundAt = useRef(0);

  // 미지원 여부는 렌더 중 파생 (effect 안 setState 회피). 서버 렌더에선 지원으로 가정.
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => typeof navigator !== "undefined" && !!navigator.geolocation,
    () => true,
  );

  // 재요청: 이벤트 핸들러에서 pending 으로 되돌린 뒤 effect 재실행.
  const refresh = useCallback(() => {
    setStatus("pending");
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!active || !supported) return;
    let cancelled = false;
    askedAt.current = Date.now();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        foundAt.current = Date.now();
        setPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setStatus("ok");
      },
      (err) => {
        if (cancelled) return;
        // 방금 잰 위치가 있으면 그걸로 — 지하철에서 앱을 다시 열 때마다 거리가 사라지지 않게
        if (err.code !== 1 && Date.now() - foundAt.current < 10 * 60_000) {
          setStatus("ok");
          return;
        }
        // PERMISSION_DENIED = 1 → denied (설정 안내 필요). POSITION_UNAVAILABLE / TIMEOUT →
        // unavailable (실내·지하 등, 재시도로 해결).
        setStatus(err.code === 1 ? "denied" : "unavailable");
      },
      {
        enableHighAccuracy: false, // 정확도 < 빠른 응답 우선 (배터리/속도)
        timeout: 15_000,
        maximumAge: 30_000,
      },
    );
    return () => {
      cancelled = true;
    };
  }, [active, supported, tick]);

  // 폰을 넣고 걷다가 다시 꺼내면 위치도 새로 — 앱이 그대로 살아 있어 한 시간 전 자리에서 잰 거리·'가까운 순' 이 보였음.
  // 지금 값은 새 위치가 올 때까지 그대로 둠(pending 으로 안 돌림). 거부한 사람에겐 다시 묻지 않음.
  useEffect(() => {
    if (!active || status === "denied") return;
    const onShow = () => {
      if (document.visibilityState === "visible" && Date.now() - askedAt.current > 60_000) setTick((t) => t + 1);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [active, status]);

  return { status: supported ? status : "unsupported", position, refresh };
}
