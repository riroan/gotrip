// 벚꽃 시기 — 일본 기상청 평년값(1991–2020, 왕벚나무)의 개화·만개일. 3월 한 달 살기에서 "언제 보러 가지?".
// 해마다 1~2주씩 차이 나므로(2023 도쿄는 평년보다 10일 이름) 실제 예보 확인 링크와 같이 보여 줌.
// ponytail: 대도시 4곳만, 숙소·장소 좌표로 가장 가까운 도시 (홋카이도·도호쿠는 4–5월이라 3월 체류엔 해당 없음).
import { haversineKm } from "./geo";

// spots: [표시 이름, 구글 지도 검색어(일본어)] — 대표 꽃구경 명소 몇 곳
type City = { name: string; lat: number; lng: number; bloom: string; full: string; spots: [string, string][] };
const CITIES: City[] = [
  { name: "도쿄", lat: 35.6812, lng: 139.7671, bloom: "03-24", full: "04-01", spots: [["우에노 공원", "上野恩賜公園"], ["메구로강", "目黒川 桜並木"], ["치도리가후치", "千鳥ヶ淵緑道"], ["신주쿠 교엔", "新宿御苑"]] },
  { name: "교토", lat: 35.0116, lng: 135.7681, bloom: "03-26", full: "04-04", spots: [["철학의 길", "哲学の道"], ["마루야마 공원", "円山公園 京都"], ["아라시야마", "嵐山"], ["헤이안 신궁", "平安神宮"]] },
  { name: "오사카", lat: 34.6937, lng: 135.5023, bloom: "03-27", full: "04-05", spots: [["오사카성 공원", "大阪城公園"], ["케마사쿠라노미야 공원", "毛馬桜之宮公園"], ["반파쿠 기념공원", "万博記念公園"]] },
  { name: "후쿠오카", lat: 33.5902, lng: 130.4017, bloom: "03-22", full: "04-01", spots: [["마이즈루 공원", "舞鶴公園 福岡"], ["니시 공원", "西公園 福岡"]] },
];
export const SAKURA_FORECAST_URL = "https://tenki.jp/sakura/expectation/";

export type SakuraPhase = "soon" | "blooming" | "full" | "falling";

const dayNum = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** date(YYYY-MM-DD) 가 평년 개화 2주 전 ~ 만개 열흘 뒤 사이면 단계, 아니면 null */
export function sakuraOn(
  date: string,
  near: { lat: number | null; lng: number | null } | null,
): { city: string; bloom: string; full: string; phase: SakuraPhase; days: number; spots: [string, string][] } | null {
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
