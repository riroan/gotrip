// 지금 있는 곳 한 번 — 누른 순간에만 (GPS 는 인터넷 없이도 됨). 못 잡으면 null.
export type Here = { lat: number; lng: number; /** 오차 반경(m) */ accuracy: number };

export function getHere(opts: { precise?: boolean } = {}): Promise<Here | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      // precise: 자전거·가게 위치를 남길 땐 정확하게, 주변 검색은 빠르게
      opts.precise ? { enableHighAccuracy: true, timeout: 12_000, maximumAge: 5_000 } : { enableHighAccuracy: false, timeout: 8_000, maximumAge: 60_000 },
    );
  });
}
