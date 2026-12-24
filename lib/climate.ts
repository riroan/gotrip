// 도시별 월 평년 기온과 옷차림 — 짐 싸기 전에 "그때 얼마나 추워?".
// 일본 기상청 1991–2020 평년, 반올림. [낮 최고 12달], [아침 최저 12달]
import { stayHomeOn } from "@/lib/day-hops";
import { haversineKm } from "@/lib/geo";

type City = { name: string; lat: number; lng: number; max: number[]; min: number[]; also?: RegExp };
const CITIES: City[] = [
  { name: "도쿄", lat: 35.6812, lng: 139.7671, max: [10, 11, 14, 19, 24, 26, 30, 31, 28, 22, 17, 12], min: [1, 2, 5, 10, 15, 19, 22, 24, 20, 15, 9, 4], also: /동경|tokyo|요코하마|가마쿠라/i },
  { name: "오사카", lat: 34.6937, lng: 135.5023, max: [10, 11, 14, 20, 25, 28, 32, 34, 30, 24, 18, 12], min: [3, 3, 6, 11, 16, 20, 25, 26, 22, 16, 10, 5], also: /osaka|고베|나라/i },
  { name: "교토", lat: 35.0116, lng: 135.7681, max: [9, 10, 14, 20, 25, 28, 32, 34, 29, 23, 17, 12], min: [2, 2, 4, 9, 15, 19, 24, 25, 21, 14, 8, 4], also: /kyoto/i },
  { name: "후쿠오카", lat: 33.5902, lng: 130.4017, max: [10, 12, 15, 20, 24, 27, 31, 33, 29, 24, 18, 13], min: [4, 4, 7, 12, 16, 20, 25, 25, 22, 16, 11, 6], also: /fukuoka|하카타|규슈|큐슈/i },
  { name: "나고야", lat: 35.1815, lng: 136.9066, max: [9, 11, 15, 20, 25, 28, 32, 33, 29, 24, 17, 12], min: [1, 1, 5, 10, 15, 19, 24, 25, 21, 15, 9, 3], also: /nagoya/i },
  { name: "삿포로", lat: 43.0618, lng: 141.3545, max: [0, 0, 5, 12, 18, 22, 25, 26, 23, 16, 9, 2], min: [-6, -6, -2, 3, 9, 13, 18, 19, 14, 8, 1, -4], also: /sapporo|홋카이도|북해도|오타루/i },
  { name: "나하", lat: 26.2124, lng: 127.6809, max: [20, 20, 22, 24, 27, 30, 32, 32, 31, 28, 25, 22], min: [15, 15, 17, 19, 22, 25, 27, 27, 26, 24, 20, 17], also: /오키나와|okinawa/i },
];
// 이보다 멀면 다른 날씨 — 틀린 기온을 보여 주느니 안 보여 줌
const REACH_KM = 100;

type Pt = { lat: number | null; lng: number | null };

/** 이 여행의 기온을 볼 도시 — 숙소 → 장소 → 여행 이름 순. 일본이 아니거나 아는 도시에서 멀면 null, 아무 단서도 없으면 도쿄 */
export function climateCityOf(trip: { title: string; timezone: string; places: (Pt & { category: string | null })[] }): string | null {
  if (trip.timezone !== "Asia/Tokyo") return null;
  const pins = trip.places.filter((p) => p.lat != null && p.lng != null);
  const stays = pins.filter((p) => p.category === "stay");
  const named = CITIES.find((c) => trip.title.includes(c.name) || c.also?.test(trip.title));
  // 숙소가 아직 없으면 이름이 먼저 — 담아 둔 곳 하나가 당일치기 근교일 수 있음
  if (stays.length === 0 && named) return named.name;
  const from = stays.length ? stays : pins;
  if (from.length === 0) return "도쿄";
  const count = new Map<string, number>();
  for (const p of from) {
    const near = CITIES.map((c) => ({ c, km: haversineKm(p, c) ?? Infinity })).sort((a, b) => a.km - b.km)[0];
    if (near.km <= REACH_KM) count.set(near.c.name, (count.get(near.c.name) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** 그날 있는 도시 — 도중에 도시를 옮긴 여행은 그 밤 숙소 쪽 (교토로 옮겼는데 '도쿄에서 먹어 볼 것' 이 나오던 것). 그날을 모르면 여행 전체로 */
export function climateCityOn(trip: Parameters<typeof stayHomeOn>[0] & { title: string; timezone: string }, iso: string | undefined): string | null {
  const home = iso ? stayHomeOn(trip, iso) : undefined;
  return climateCityOf(home ? { ...trip, places: [home] } : trip);
}

/** 그달에 가장 오래 있는 도시 — 12월은 도쿄, 1월은 교토인 여행의 달마다 기온 */
export function climateCityIn(trip: Parameters<typeof climateCityOn>[0], month: number): string | null {
  const count = new Map<string | null, number>();
  for (const d of trip.days) {
    if (Number(d.date.slice(5, 7)) !== month) continue;
    const c = climateCityOn(trip, d.date.slice(0, 10));
    count.set(c, (count.get(c) ?? 0) + 1);
  }
  return count.size ? [...count].sort((a, b) => b[1] - a[1])[0][0] : climateCityOf(trip);
}

function wearFor(max: number, min: number): string {
  if (max <= 5) return "두꺼운 패딩·장갑·미끄럼 방지 신발";
  if (max <= 11) return "두꺼운 코트·목도리";
  if (max <= 13) return "코트·얇은 내의";
  if (max <= 15) return "가벼운 코트, 안에 니트";
  if (max <= 18) return "니트에 재킷";
  if (max <= 21) return "긴팔에 겉옷 하나";
  if (max <= 25) return min >= 18 ? "반팔에 얇은 겉옷" : "긴팔·얇은 겉옷";
  if (max <= 28) return "반팔에 얇은 겉옷";
  return "반팔·양산·모자";
}

/** 짐 쌀 때 — 그 달의 보통 기온과 옷차림 */
export function climateFor(city: string | null, month: number): { max: number; min: number; wear: string } | null {
  const c = CITIES.find((x) => x.name === city);
  if (!c || !(month >= 1 && month <= 12)) return null;
  const [max, min] = [c.max[month - 1], c.min[month - 1]];
  // 6월 장마 — 홋카이도는 장마가 거의 없음
  return { max, min, wear: wearFor(max, min) + (month === 6 && c.name !== "삿포로" ? ", 우산" : "") };
}
