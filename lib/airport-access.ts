// 공항 ↔ 시내 — 첫날 "뭘 타고 숙소까지 가지?"와 마지막 날 돌아가는 길.
// 노선 이름·대략 걸리는 시간처럼 잘 안 바뀌는 것만. 요금·막차 시각은 바뀌고 틀리면 해로워서 비교 말로만.
import { climateCityOf } from "@/lib/climate";
import { bookingIsoToInput } from "@/lib/booking-time";
import { haversineKm } from "@/lib/geo";
import { STAY_AREAS, stayAreaIn, type StayArea } from "@/lib/stay-areas";

/** near: 이 길이 편한 동네 (lib/stay-areas 이름) */
export type Ride = { name: string; ja: string; time: string; note: string; near: string[] };
export type Airport = { code: string; name: string; rides: Ride[]; tip?: string };

export const AIRPORTS: Airport[] = [
  {
    code: "NRT",
    name: "나리타",
    rides: [
      { name: "스카이라이너", ja: "スカイライナー", time: "우에노 약 45분", note: "전석 지정이라 앉아서 가. 닛포리에서 야마노테선으로 갈아타기 좋아", near: ["우에노", "이케부쿠로", "기타센주"] },
      { name: "나리타 익스프레스", ja: "成田エクスプレス", time: "도쿄역 약 1시간, 신주쿠 약 1시간 20분", note: "전석 지정. 시부야·신주쿠까지 갈아타지 않아", near: ["나카노", "고엔지", "기치조지", "산겐자야"] },
      { name: "게이세이 액세스 특급", ja: "アクセス特急", time: "아사쿠사 약 1시간", note: "지하철 아사쿠사선으로 이어져. 특급권이 없어 스카이라이너보다 훨씬 싸", near: ["아사쿠사", "긴시초", "기요스미시라카와", "가마타"] },
      { name: "공항버스", ja: "エアポートバス東京・成田", time: "도쿄역 약 1시간 10분", note: "제일 싼 편이고 큰 짐은 맡기고 타. 길이 막히면 늦어", near: [] },
    ],
  },
  {
    code: "HND",
    name: "하네다",
    rides: [
      { name: "게이큐선", ja: "京急線", time: "시나가와 약 15분, 아사쿠사 약 40분", note: "아사쿠사선으로 이어지는 열차가 많아. 행선지를 보고 타", near: ["아사쿠사", "우에노", "긴시초", "기요스미시라카와", "가마타", "산겐자야"] },
      { name: "도쿄 모노레일", ja: "東京モノレール", time: "하마마쓰초 약 20분", note: "야마노테선으로 갈아탈 때. 바다 쪽 전망이 좋아", near: ["기타센주"] },
      { name: "리무진버스", ja: "リムジンバス", time: "신주쿠·이케부쿠로 1시간 안팎", note: "큰 짐 맡기고 갈아타지 않고. 길이 막히면 늦어", near: ["이케부쿠로", "기치조지", "나카노", "고엔지"] },
    ],
  },
  {
    code: "KIX",
    name: "간사이",
    rides: [
      { name: "난카이 공항급행", ja: "空港急行", time: "난바 약 45분", note: "난바까지 제일 싸. 특급 라피트(ラピート)는 조금 빠르고 전석 지정", near: ["난바", "혼마치"] },
      { name: "하루카", ja: "はるか", time: "덴노지 약 35분, 신오사카 약 50분, 교토 약 1시간 20분", note: "JR 특급. 외국인용 할인 표가 있으니 타기 전에 찾아봐", near: ["덴노지", "신오사카", "교토역", "시조오미야", "데마치야나기", "니조"] },
      { name: "간쿠 쾌속", ja: "関空快速", time: "오사카역 약 1시간 10분", note: "JR 간조선 역(덴마·후쿠시마·교바시)까지 한 번에. 공항 갈 때는 1–4호차 — 나머지 칸은 와카야마로 가", near: ["덴마", "후쿠시마", "교바시"] },
      { name: "리무진버스", ja: "リムジンバス", time: "우메다 약 1시간, 교토 약 1시간 30분", note: "큰 짐 맡기고 갈아타지 않고. 길이 막히면 늦어", near: [] },
    ],
  },
  {
    code: "FUK",
    name: "후쿠오카",
    tip: "국제선 터미널엔 지하철역이 없어 — 무료 셔틀버스로 국내선 터미널에 가서 타.",
    rides: [
      { name: "지하철 공항선", ja: "空港線", time: "하카타 약 5분, 덴진 약 11분", note: "국내선 터미널에서. 니시진까지도 한 번에", near: ["하카타", "덴진", "야쿠인", "니시진"] },
      { name: "버스", ja: "博多駅行きバス", time: "하카타역 약 20분", note: "국제선 터미널 앞에서 바로 타. 짐이 많으면 이쪽이 편해", near: [] },
    ],
  },
  {
    code: "NGO",
    name: "주부(나고야)",
    rides: [
      { name: "뮤스카이", ja: "ミュースカイ", time: "나고야역 약 30분", note: "메이테쓰 특급. 전석 지정", near: [] },
      { name: "메이테쓰 특급", ja: "特急", time: "나고야역 약 40분", note: "지정석이 아닌 칸은 특급권 없이 타서 더 싸", near: [] },
    ],
  },
  {
    code: "CTS",
    name: "신치토세",
    tip: "겨울엔 눈으로 열차·버스가 늦거나 멈추는 날이 있어 — 돌아갈 땐 넉넉히.",
    rides: [
      { name: "쾌속 에어포트", ja: "快速エアポート", time: "삿포로역 약 40분", note: "JR. 큰 짐이 있으면 지정석(u시트)이 편해", near: ["삿포로역", "마루야마"] },
      { name: "공항버스", ja: "空港連絡バス", time: "스스키노 1시간 넘게", note: "스스키노·나카지마공원 쪽 호텔 앞에 서는 버스가 있어", near: ["스스키노", "나카지마공원"] },
    ],
  },
  {
    code: "OKA",
    name: "나하",
    rides: [
      { name: "유이레일", ja: "ゆいレール", time: "국제거리(마키시) 약 15분", note: "나하 시내는 이걸로 충분해. 국내선 터미널과 이어져", near: [] },
      { name: "렌터카", ja: "レンタカー", time: "셔틀 타고 영업소로", note: "중부·북부에 묵으면. 받는 데만 1시간쯤 걸리는 날이 많아", near: [] },
    ],
  },
];

const BY_CITY: Record<string, string[]> = { 도쿄: ["NRT", "HND"], 오사카: ["KIX"], 교토: ["KIX"], 후쿠오카: ["FUK"], 나고야: ["NGO"], 삿포로: ["CTS"], 나하: ["OKA"] };
const WORDS: [RegExp, string][] = [
  [/\bNRT\b|나리타/i, "NRT"],
  [/\bHND\b|하네다/i, "HND"],
  [/\bKIX\b|간사이\s*(국제)?공항/i, "KIX"],
  [/\bFUK\b|후쿠오카\s*(국제)?공항/i, "FUK"],
  [/\bNGO\b|주부\s*(국제)?공항|나고야\s*(국제)?공항/i, "NGO"],
  [/\bCTS\b|신치토세/i, "CTS"],
  [/\bOKA\b|나하\s*공항/i, "OKA"],
];

type Pt = { name?: string; alias?: string | null; lat: number | null; lng: number | null; category: string | null };
type Trip = {
  title: string;
  timezone: string;
  places: Pt[];
  bookings: { kind: string; title: string; location: string | null; startAt: string }[];
};

/** 이 여행의 공항 — 항공권에 적힌 공항, 없으면 도시에서 (도쿄는 둘 다). out: 돌아가는 편 */
export function airportsOf(trip: Trip, out = false): Airport[] {
  if (trip.timezone !== "Asia/Tokyo") return [];
  const flights = trip.bookings.filter((b) => b.kind === "flight").sort((a, b) => a.startAt.localeCompare(b.startAt));
  const f = out ? flights[flights.length - 1] : flights[0];
  if (f) {
    const text = `${f.title} ${f.location ?? ""}`;
    const code = WORDS.find(([re]) => re.test(text))?.[1];
    if (code) return AIRPORTS.filter((a) => a.code === code);
  }
  const city = climateCityOf(trip);
  const codes = (city && BY_CITY[city]) || [];
  return AIRPORTS.filter((a) => codes.includes(a.code));
}

/**
 * 공항과 오갈 숙소의 동네 — 내린 날은 첫 숙소, 돌아가는 날(out)은 마지막 숙소. 예약 글에서, 없으면 숙소 좌표에서 제일 가까운 아는 동네(2km 안).
 * 다른 숙소로 대신하지 않음: 난바에서 교토로 옮긴 여행의 마지막 날 '난바에서 공항까지' 가 뜨던 것.
 */
export function stayAreaOf(trip: Trip, { airport, out = false, home }: { airport?: Airport; out?: boolean; /** 그 밤 묵는 숙소 장소 */ home?: Pt } = {}): StayArea | null {
  const cities = airport ? Object.keys(BY_CITY).filter((c) => BY_CITY[c].includes(airport.code)) : [climateCityOf(trip)];
  const booked = trip.bookings.filter((x) => x.kind === "stay").sort((a, z) => a.startAt.localeCompare(z.startAt)).at(out ? -1 : 0);
  if (booked) {
    for (const city of cities) {
      const hit = stayAreaIn(`${booked.title} ${booked.location ?? ""}`, city);
      if (hit) return hit;
    }
  }
  const saved = trip.places.filter((p) => p.category === "stay" && p.lat != null && p.lng != null);
  const stay = home?.lat != null ? home : saved.length === 1 || !booked ? saved[0] : undefined;
  if (!stay) return null;
  const near = STAY_AREAS.filter((a) => cities.includes(a.city)).map((a) => ({ a, km: haversineKm(stay, a) ?? Infinity })).sort((x, y) => x.km - y.km)[0];
  return near && near.km <= 2 ? near.a : null;
}

/** 숙소 동네로 가기 편한 길 먼저 */
export function ridesFor(airport: Airport, area: StayArea | null): { ride: Ride; fits: boolean }[] {
  return airport.rides
    .map((ride) => ({ ride, fits: !!area && ride.near.includes(area.name) }))
    .sort((a, b) => Number(b.fits) - Number(a.fits));
}

/** 여행지에 내리는 시각 — 첫날(밤 비행기면 다음 날) 내리는 편만. 귀국편만 적어 둔 여행에서 한국 도착을 보지 않게. late: 막차가 끊기는 시간대 */
export function landingOf(trip: { days: { date: string }[]; bookings: { kind: string; endAt: string | null; localTime: boolean }[] }): { time: string; late: boolean } | null {
  const day2 = (trip.days[1] ?? trip.days[0])?.date.slice(0, 10) ?? "";
  const lands = trip.bookings
    .flatMap((b) => (b.kind === "flight" && b.endAt ? [bookingIsoToInput(b.endAt, b.localTime)] : []))
    .filter((at) => at.slice(0, 10) <= day2)
    .sort();
  // 경유면 그날의 마지막 도착이 여행지
  const at = lands.filter((x) => x.slice(0, 10) === lands[0].slice(0, 10)).at(-1);
  if (!at) return null;
  const time = at.slice(11, 16);
  return { time, late: time >= "21:00" || time < "05:00" };
}
