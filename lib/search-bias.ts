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

// 여행 제목 속 도시 → 좌표. 시간대만 보면 오사카 여행도 도쿄에서 열려서, 제목에 도시가 있으면 그쪽 먼저.
const TITLE_CENTER: ReadonlyArray<[RegExp, [number, number]]> = [
  [/오사카|간사이|칸사이|osaka|kansai/i, [34.6937, 135.5023]],
  [/교토|kyoto/i, [35.0116, 135.7681]],
  [/후쿠오카|규슈|큐슈|fukuoka|kyushu/i, [33.5902, 130.4017]],
  [/오카야마|okayama/i, [34.6551, 133.9195]],
  [/돗토리|tottori/i, [35.5011, 134.2351]],
  [/나가사키|nagasaki/i, [32.7503, 129.8779]],
  [/가고시마|kagoshima/i, [31.5966, 130.5571]],
  [/센다이|sendai/i, [38.2682, 140.8694]],
  [/삿포로|홋카이도|sapporo/i, [43.0618, 141.3545]],
  [/오키나와|나하|okinawa/i, [26.2124, 127.6809]],
  [/나고야|nagoya/i, [35.1815, 136.9066]],
  [/고베|kobe/i, [34.6901, 135.1955]],
  [/구마모토|kumamoto/i, [32.8032, 130.7079]],
  [/가나자와|kanazawa/i, [36.5613, 136.6562]],
  [/히로시마|hiroshima/i, [34.3853, 132.4553]],
  [/부산|busan/i, [35.1796, 129.0756]],
  [/제주|jeju/i, [33.4996, 126.5312]],
  [/경주/, [35.8562, 129.2247]],
  [/강릉|속초/, [37.7519, 128.8761]],
  [/여수/, [34.7604, 127.6622]],
  [/가오슝|kaohsiung/i, [22.6273, 120.3014]],
  [/다낭|호이안|danang|da nang/i, [16.0544, 108.2022]],
  [/하노이|hanoi/i, [21.0278, 105.8342]],
  [/나트랑|냐짱/, [12.2388, 109.1967]],
  [/치앙마이|chiang ?mai/i, [18.7883, 98.9853]],
  [/푸켓|phuket/i, [7.8804, 98.3923]],
  [/베이징|beijing/i, [39.9042, 116.4074]],
  [/로마|rome/i, [41.9028, 12.4964]],
  [/베를린|berlin/i, [52.52, 13.405]],
  [/바르셀로나|barcelona/i, [41.3874, 2.1686]],
  [/샌프란시스코|san francisco/i, [37.7749, -122.4194]],
  [/멜버른|melbourne/i, [-37.8136, 144.9631]],
];

function baseCenter(timezone: string, title?: string): [number, number] | undefined {
  return (title && TITLE_CENTER.find(([re]) => re.test(title))?.[1]) || TZ_CENTER[timezone];
}

// 지도 기본 중심 — 좌표 있는 장소가 아직 없을 때 (예전엔 모든 여행이 교토로 열림)
export function tzCenter(timezone: string, title?: string): { lat: number; lng: number } | null {
  const c = baseCenter(timezone, title);
  return c ? { lat: c[0], lng: c[1] } : null;
}

const PAD = 0.15; // 위경도 약 15km 여유

export function searchBias(places: Pt[], timezone: string, title?: string): Bounds | null {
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
  const c = baseCenter(timezone, title);
  if (!c) return null;
  const pad = 0.4; // 도시 전체 정도
  return { north: c[0] + pad, south: c[0] - pad, east: c[1] + pad, west: c[1] - pad };
}
