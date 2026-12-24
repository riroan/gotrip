// 찾기에서만 덧붙이는 것 — 회화·생활 정보 밖에 흩어진 공항 가는 길·연말연시·행사·명소.
// "라피트", "설날", "스카이빌딩" 을 쳐도 '찾은 게 없어' 였음.
import { airportsOf } from "@/lib/airport-access";
import { citySpots, SPOT_CITIES, spotCitiesFor, spotNotes } from "@/lib/city-spots";
import { climateCityOf } from "@/lib/climate";
import { festivalsIn } from "@/lib/festivals";
import type { InfoItem } from "@/lib/local-guide";
import { newYearDays, newYearTips } from "@/lib/new-year";
import type { TripDetail } from "@/lib/hooks/trip-data/core";
import { formatDayMarker } from "@/lib/trip-helpers";

/** keys: 화면엔 안 나오지만 이 말로도 찾게 */
export type ExtraInfo = InfoItem & { keys?: string; spot?: { name: string; ja: string; lat: number; lng: number; notes: string; category: "sight" } };

/** 명소 모아보기에선 저마다 큰 도시지만 당일로 다녀오는 사이 */
const ALSO_NEAR: Record<string, string[]> = { 오사카: ["교토"], 교토: ["오사카"] };

/** 흔히 부르는 다른 이름 */
const NICK: Record<string, string> = { "유니버설 스튜디오 재팬": "USJ 유니버셜 유니버설스튜디오", "신세카이·쓰텐카쿠": "츠텐카쿠 통천각", "헵파이브 관람차": "우메다 대관람차", "호젠지 요코초": "호젠지요코쵸", "우메키타 공원 (그랑그린)": "그랜드프론트 그랑그린", 가이유칸: "해유관 아쿠아리움", 금각사: "킨카쿠지", 은각사: "긴카쿠지", 기요미즈데라: "청수사", 도다이지: "동대사 사슴공원", "하루카스 300": "아베노 전망대", "구로몬 시장": "흑문시장" };

/** 같은 뜻으로 치는 말 — 회화·생활 정보에서만 */
const ALSO: [RegExp, string][] = [
  [/이코카|스이카|파스모|icoca|suica|ic카드/, "교통카드"],
  [/약국|드럭/, "드럭스토어"],
  [/환전|현금/, "atm"],
  [/교환|반품/, "환불"],
  [/변기|토이레/, "화장실"],
  [/콘센트|충전기|돼지코|어댑터/, "전기"],
  [/캐리어|트렁크/, "짐"],
  [/분실|유실물|지갑|잃어버/, "분실물"],
  [/우버|uber|택시앱|카카오택시|didi/, "택시"],
  [/첫차|심야버스|막차시간/, "막차"],
  [/전압|변압기/, "전기"],
  [/비행기|수하물|체크인/, "공항"],
  [/하츠모데|첫참배|해돋이|일출|복주머니|럭키백|카운트다운/, "연말연시"],
  [/신정|새해|연말|정월/, "연말연시"],
];
export const alsoWord = (q: string): string | null => {
  const k = q.toLowerCase().replace(/\s+/g, "");
  return ALSO.find(([re]) => new RegExp(`^(?:${re.source})$`).test(k))?.[1] ?? null;
};

export function searchExtras(trip: TripDetail): ExtraInfo[] {
  if (trip.timezone !== "Asia/Tokyo") return [];
  const city = climateCityOf(trip);
  const isos = trip.days.map((d) => d.date.slice(0, 10));
  const own = airportsOf(trip);
  const airports = own.map((a) => ({
    title: `${a.name}공항 오가는 길`,
    body: [a.tip, ...a.rides.map((r) => `${r.name}(${r.ja}) — ${r.time}. ${r.note}`)].filter(Boolean).join("\n"),
    keys: "공항버스 리무진 시내",
  }));
  const year = newYearTips(newYearDays(trip.timezone, isos), city).map((t) => ({ title: `연말연시 · ${t.title}`, body: t.body, keys: "설날 신정 새해 연말 정월 초하루" }));
  const fests = festivalsIn(isos, () => city).map((x) => ({
    title: x.name,
    body: `${formatDayMarker(x.from)}${x.to === x.from ? "" : `–${formatDayMarker(x.to)}`} · ${x.note}`,
    keys: `축제 행사 이벤트 ${x.ja}`,
    spot: { name: x.name, ja: x.ja, lat: x.lat, lng: x.lng, notes: x.note, category: "sight" },
  }));
  // 들르는 도시와 그 근교만 — 전국 명소가 섞이면 엉뚱한 곳이 나옴
  const near = spotCitiesFor(trip.title, trip.places);
  const last = near.lastIndexOf(near.find((c) => c === city) ?? "");
  const spots = [...new Set([...near.slice(0, Math.max(last + 1, near.findIndex((c, i) => i > last && SPOT_CITIES.includes(c)))), ...(city ? (ALSO_NEAR[city] ?? []) : [])])]
    .flatMap((c) => citySpots(c).map((s) => ({ c, s })))
    .map(({ c, s }) => ({
      title: s.name,
      body: `${c} · ${s.hint}${s.closed ? ` · 휴무 ${s.closed}` : ""}${s.reserve ? " · 예약 필요" : ""}`,
      keys: `${s.theme} ${s.ja} ${NICK[s.name] ?? ""}`,
      spot: { name: s.name, ja: s.ja, lat: s.lat, lng: s.lng, notes: spotNotes(s), category: "sight" },
    }));
  return [...airports, ...year, ...fests, ...spots];
}
