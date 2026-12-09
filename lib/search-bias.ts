// 장소 검색 지역 편향 — 여행지 근처 결과가 먼저 나오게 (도쿄 여행에서 "이치란" → 한국 지점 X).
// 1) 이미 담은 장소들의 범위(+여유), 2) 없으면 시간대 대표 도시 주변, 3) 둘 다 없으면 편향 없음.
// "편향"이라 범위 밖 결과도 여전히 나옴 (다른 도시 당일치기 등).
export type Bounds = { north: number; south: number; east: number; west: number };

type Pt = { lat: number | null; lng: number | null };

// 자주 쓰는 시간대 → 대표 도시 좌표 (새 여행 폼의 프리셋과 대응)
const TZ_CENTER: Record<string, [number, number]> = {
  "Asia/Seoul": [37.5665, 126.978],
  "Asia/Tokyo": [35.6812, 139.7671],
  "Asia/Shanghai": [31.2304, 121.4737],
  "Asia/Taipei": [25.033, 121.5654],
  "Asia/Bangkok": [13.7563, 100.5018],
  "Asia/Singapore": [1.3521, 103.8198],
  "Asia/Ho_Chi_Minh": [10.8231, 106.6297],
  "Europe/London": [51.5072, -0.1276],
  "Europe/Paris": [48.8566, 2.3522],
  "Europe/Berlin": [52.52, 13.405],
  "Europe/Rome": [41.9028, 12.4964],
  "America/Los_Angeles": [34.0522, -118.2437],
  "America/New_York": [40.7128, -74.006],
  "America/Vancouver": [49.2827, -123.1207],
  "Australia/Sydney": [-33.8688, 151.2093],
  "Pacific/Auckland": [-36.8485, 174.7633],
};

// 지도 기본 중심 — 좌표 있는 장소가 아직 없을 때 (예전엔 모든 여행이 교토로 열림)
export function tzCenter(timezone: string): { lat: number; lng: number } | null {
  const c = TZ_CENTER[timezone];
  return c ? { lat: c[0], lng: c[1] } : null;
}

const PAD = 0.15; // 위경도 약 15km 여유

export function searchBias(places: Pt[], timezone: string): Bounds | null {
  const pts = places.filter((p): p is { lat: number; lng: number } => p.lat != null && p.lng != null);
  if (pts.length > 0) {
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    return {
      north: Math.min(90, Math.max(...lats) + PAD),
      south: Math.max(-90, Math.min(...lats) - PAD),
      east: Math.min(180, Math.max(...lngs) + PAD),
      west: Math.max(-180, Math.min(...lngs) - PAD),
    };
  }
  const c = TZ_CENTER[timezone];
  if (!c) return null;
  const pad = 0.4; // 도시 전체 정도
  return { north: c[0] + pad, south: c[0] - pad, east: c[1] + pad, west: c[1] - pad };
}
