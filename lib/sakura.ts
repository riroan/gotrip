// 벚꽃 시기 — 일본 기상청 평년값(1991–2020, 왕벚나무)의 개화·만개일. 3월 한 달 살기에서 "언제 보러 가지?".
// 해마다 1~2주씩 차이 나므로(2023 도쿄는 평년보다 10일 이름) 실제 예보 확인 링크와 같이 보여 줌.
// ponytail: 대도시 4곳만, 숙소·장소 좌표로 가장 가까운 도시 (홋카이도·도호쿠는 4–5월이라 3월 체류엔 해당 없음).
import { haversineKm } from "./geo";

// spots: [표시 이름, 일본어 이름(지도 검색·택시), 위도, 경도] — 대표 꽃구경 명소 몇 곳 (좌표는 공원 중심 근처)
export type SakuraSpot = [string, string, number, number];
type City = { name: string; lat: number; lng: number; bloom: string; full: string; spots: SakuraSpot[] };
const CITIES: City[] = [
  { name: "도쿄", lat: 35.6812, lng: 139.7671, bloom: "03-24", full: "04-01", spots: [["우에노 공원", "上野恩賜公園", 35.7148, 139.7745], ["메구로강", "目黒川 桜並木", 35.644, 139.6989], ["치도리가후치", "千鳥ヶ淵緑道", 35.6905, 139.7449], ["신주쿠 교엔", "新宿御苑", 35.6852, 139.7101]] },
  { name: "교토", lat: 35.0116, lng: 135.7681, bloom: "03-26", full: "04-04", spots: [["철학의 길", "哲学の道", 35.0237, 135.7944], ["마루야마 공원", "円山公園 京都", 35.0035, 135.781], ["아라시야마", "嵐山 渡月橋", 35.0127, 135.6778], ["헤이안 신궁", "平安神宮", 35.016, 135.7824]] },
  { name: "오사카", lat: 34.6937, lng: 135.5023, bloom: "03-27", full: "04-05", spots: [["오사카성 공원", "大阪城公園", 34.6873, 135.5262], ["케마사쿠라노미야 공원", "毛馬桜之宮公園", 34.702, 135.518], ["반파쿠 기념공원", "万博記念公園", 34.8094, 135.5324]] },
  { name: "후쿠오카", lat: 33.5902, lng: 130.4017, bloom: "03-22", full: "04-01", spots: [["마이즈루 공원", "舞鶴公園 福岡", 33.5853, 130.383], ["니시 공원", "西公園 福岡", 33.597, 130.377]] },
];
export const SAKURA_FORECAST_URL = "https://tenki.jp/sakura/expectation/";

export type SakuraPhase = "soon" | "blooming" | "full" | "falling";

const dayNum = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** date(YYYY-MM-DD) 가 평년 개화 2주 전 ~ 만개 열흘 뒤 사이면 단계, 아니면 null */
export function sakuraOn(
  date: string,
  near: { lat: number | null; lng: number | null } | null,
): { city: string; bloom: string; full: string; phase: SakuraPhase; days: number; spots: SakuraSpot[] } | null {
  let city = CITIES[0];
  if (near?.lat != null && near.lng != null) {
    let best = Infinity;
    for (const c of CITIES) {
      const km = haversineKm(near, c)!;
      if (km < best) [best, city] = [km, c];
    }
    if (best > 150) return null; // 대도시 4곳에서 먼 지역(홋카이도·오키나와 등)은 시기가 달라 표시 안 함
  }
  const y = date.slice(0, 4);
  const d = dayNum(date);
  const bloom = dayNum(`${y}-${city.bloom}`);
  const full = dayNum(`${y}-${city.full}`);
  let phase: SakuraPhase;
  if (d < bloom - 14 || d > full + 10) return null;
  if (d < bloom) phase = "soon";
  else if (d < full - 2) phase = "blooming";
  else if (d <= full + 4) phase = "full";
  else phase = "falling";
  const md = (s: string) => `${Number(s.slice(0, 2))}/${Number(s.slice(3))}`;
  return { city: city.name, bloom: md(city.bloom), full: md(city.full), phase, days: Math.round(bloom - d), spots: city.spots };
}

/** 여행 기간이 평년 벚꽃 시기(개화 2주 전~만개 열흘 뒤)와 겹치면 그 도시·명소 (출발 전 '명소 담기'용) */
export function sakuraTrip(dates: string[], near: (iso: string) => { lat: number; lng: number } | null) {
  // 만개 때 있는 도시가 우선 — 첫 도시(개화 전)에서 며칠 묵고 옮기면 꽃은 다음 도시에서 봄
  const rank: Record<SakuraPhase, number> = { full: 3, blooming: 2, falling: 1, soon: 0 };
  let best: NonNullable<ReturnType<typeof sakuraOn>> | null = null;
  for (const d of dates) {
    const s = sakuraOn(d, near(d));
    if (s && (!best || rank[s.phase] > rank[best.phase])) best = s;
  }
  return best && { city: best.city, bloom: best.bloom, full: best.full, spots: best.spots };
}

// 이동 표시용 이름만 — 벚꽃 평년값은 없음 ("다른 지역으로 이동" 대신 "오카야마로 이동")
const MORE_CITIES = [
  { name: "오카야마", lat: 34.6551, lng: 133.9195 },
  { name: "돗토리", lat: 35.5011, lng: 134.2351 },
  { name: "히로시마", lat: 34.3853, lng: 132.4553 },
  { name: "고베", lat: 34.6901, lng: 135.1955 },
  { name: "히메지", lat: 34.8394, lng: 134.6939 },
  { name: "와카야마", lat: 34.226, lng: 135.1675 },
  { name: "다카마쓰", lat: 34.3428, lng: 134.0466 },
  { name: "마쓰에", lat: 35.4681, lng: 133.0484 },
  { name: "미야지마", lat: 34.296, lng: 132.3198 },
  { name: "기타큐슈", lat: 33.8835, lng: 130.8752 },
  { name: "벳푸", lat: 33.2846, lng: 131.4914 },
  { name: "요코하마", lat: 35.4437, lng: 139.638 },
  { name: "가마쿠라", lat: 35.3192, lng: 139.5467 },
  { name: "하코네", lat: 35.2324, lng: 139.1069 },
  { name: "닛코", lat: 36.7199, lng: 139.6982 },
  { name: "나라", lat: 34.6851, lng: 135.8048 },
  { name: "나고야", lat: 35.1815, lng: 136.9066 },
  { name: "가나자와", lat: 36.5613, lng: 136.6562 },
  { name: "나가사키", lat: 32.7503, lng: 129.8779 },
  { name: "구마모토", lat: 32.8032, lng: 130.7079 },
  { name: "가고시마", lat: 31.5966, lng: 130.5571 },
  { name: "센다이", lat: 38.2682, lng: 140.8694 },
  { name: "삿포로", lat: 43.0618, lng: 141.3545 },
];

/** 좌표에서 60km 안 가장 가까운 도시 이름 — '교토로 이동' 같은 표시용 */
export function nearCity(pt: { lat: number; lng: number } | null | undefined): string | null {
  if (!pt) return null;
  // 교토·오사카는 43km 거리 — 먼저 걸리는 도시가 아니라 가장 가까운 도시
  let best: { name: string; km: number } | null = null;
  for (const c of [...CITIES, ...MORE_CITIES]) {
    const km = haversineKm(pt, c) ?? Infinity;
    if (km <= 60 && (!best || km < best.km)) best = { name: c.name, km };
  }
  return best?.name ?? null;
}
