// 하루 이름 — 장소를 정하기 전의 큰 그림("가마쿠라 당일치기"·"쉬는 날"). 고를 거리와 당일치기 안내.
import { nearCity } from "@/lib/sakura";

export const DAY_TITLE_MAX = 60;

const PARK = /유니버[설셜] ?스튜디오|유니버[설셜]$|\bUSJ\b|디즈니(?!\s?스토어)|후지큐|레고랜드|에버랜드|롯데월드(?!\s?몰)|Universal Studios|Disney ?(?:land|sea)|ユニバーサル・?スタジオ|ディズニー(?:ランド|シー)/i;

/** 하루 종일 있는 놀이공원인 장소 — '…호텔 앳 유니버설 스튜디오' 같은 숙소·매장은 아님 */
export const themePark = (name: string | null | undefined) => !!name && !/호텔|hotel|ホテル|플래그십|flagship/i.test(name) && PARK.test(name);

/** 장소 추천·나눠 넣기에서 비워 둘 날 — 쉬기로 했거나 멀리 가거나 놀이공원 가는 날 */
export function keepFree(title: string | null | undefined): boolean {
  return !!title && (/쉬는|쉬기|휴식|당일치기|이동하는/.test(title) || PARK.test(title));
}

const BASIC = ["쉬는 날", "동네 산책·카페", "쇼핑", "미술관·박물관", "장보기·빨래", "이동하는 날"];

/** 달력 칸에 들어갈 짧은 이름 — "하코네 당일치기" → "하코네" */
export function shortTitle(title: string): string {
  const t = title.trim().replace(/\s*쪽$/, "");
  if (t === "이동하는 날") return "이동";
  return t.replace(/\s/g, "").length <= 4 ? t : t.split(/[\s·,(/]+/)[0].slice(0, 5);
}

export type DayTrip = { name: string; hint: string };

// 당일치기로 많이 가는 곳 — 걸리는 시간은 편도 어림 (열차·시간대에 따라 다름)
const TRIPS: Record<string, DayTrip[]> = {
  도쿄: [
    { name: "가마쿠라·에노시마", hint: "도쿄역에서 JR 약 1시간 — 대불·에노덴·바다. 주말엔 에노덴이 붐벼" },
    { name: "요코하마", hint: "시부야에서 약 30분 — 미나토미라이 야경·차이나타운, 오후에 가도 돼" },
    { name: "하코네", hint: "신주쿠에서 로망스카 약 1시간 30분 — 온천·아시노호. 하코네 프리패스가 편해" },
    { name: "닛코", hint: "아사쿠사에서 도부 특급 약 2시간 — 도쇼구·폭포. 산이라 도쿄보다 꽤 추워" },
    { name: "가와구치코(후지산)", hint: "신주쿠에서 고속버스 약 2시간 — 맑은 날 아침이 잘 보여, 예보 보고 정하기" },
    { name: "가와고에", hint: "이케부쿠로에서 약 30분 — 옛 창고 거리, 반나절이면 충분해" },
    { name: "다카오산", hint: "신주쿠에서 게이오선 약 1시간 — 케이블카 있는 가벼운 등산" },
  ],
  오사카: [
    { name: "교토", hint: "신쾌속 약 30분 — 인기 절은 아침 일찍이 한가해" },
    { name: "나라", hint: "난바에서 긴테쓰 약 40분 — 사슴 공원·도다이지" },
    { name: "고베", hint: "신쾌속 약 25분 — 기타노·항구 야경, 아리마 온천까지 묶기 좋아" },
    { name: "히메지", hint: "신쾌속 약 1시간 — 히메지성, 벚꽃 철엔 아침 줄이 길어" },
    { name: "유니버설 스튜디오", hint: "오사카역에서 약 15분 — 입장권은 미리, 평일이 덜 붐벼" },
    { name: "고야산", hint: "난바에서 약 2시간 — 산속 절 마을, 한겨울·초봄엔 눈" },
    { name: "아리마 온천", hint: "고속버스 약 1시간, 고베 산노미야에서 약 30분 — 추운 날 반나절 온천" },
    { name: "우지", hint: "약 1시간 — 뵤도인·말차, 후시미 이나리와 묶기 좋아" },
    { name: "미노오", hint: "우메다에서 한큐 약 30분 + 숲길 40분 — 폭포까지 걷는 반나절" },
    { name: "사카이", hint: "난바에서 난카이 약 10분 — 큰 고분과 부엌칼 거리, 반나절" },
    { name: "와카야마", hint: "난바에서 난카이 특급 약 1시간 — 성과 바닷가 어시장" },
  ],
  교토: [
    { name: "아라시야마", hint: "교토역에서 JR 약 15분 — 대나무 숲은 아침 8시 전이 한가해" },
    { name: "나라", hint: "교토역에서 JR 약 45분 — 사슴 공원·도다이지" },
    { name: "우지", hint: "교토역에서 JR 약 20분 — 뵤도인·말차" },
    { name: "오사카", hint: "신쾌속 약 30분 — 도톤보리·쇼핑, 저녁까지" },
    { name: "기후네·구라마", hint: "데마치야나기에서 에이덴 약 30분 — 산길 걷기" },
  ],
  후쿠오카: [
    { name: "다자이후", hint: "덴진에서 약 30분 — 매화로 이름난 신사, 반나절이면 충분해" },
    { name: "이토시마", hint: "하카타에서 약 40분 — 바다 카페, 버스가 드물어 시간표 확인" },
    { name: "야나가와", hint: "덴진에서 약 50분 — 뱃놀이·장어" },
    { name: "유후인", hint: "하카타에서 특급·버스 약 2시간 — 온천 마을, 좌석 예약" },
    { name: "모지코", hint: "하카타에서 약 1시간 30분 — 항구 옛 거리·야키카레" },
  ],
  삿포로: [
    { name: "오타루", hint: "삿포로역에서 약 45분 — 운하·초밥, 오후에 가도 돼" },
    { name: "노보리베쓰", hint: "특급 약 1시간 10분 + 버스 — 온천·지옥 계곡" },
    { name: "조잔케이", hint: "버스 약 1시간 — 가까운 온천 마을" },
  ],
  나고야: [
    { name: "이누야마", hint: "메이테쓰 약 30분 — 성과 성 아래 거리" },
    { name: "이세 신궁", hint: "긴테쓰 특급 약 1시간 30분 — 오카게요코초까지" },
    { name: "다카야마", hint: "특급 약 2시간 20분 — 옛 거리, 하루가 꽉 차" },
  ],
};

/** 묵는 도시(없으면 여행 이름에 든 도시)에서 다녀올 만한 곳 */
export function dayTripsFrom(city: string | null, tripTitle = "", timezone?: string): DayTrip[] {
  const key = baseCity(city, tripTitle, timezone);
  return key ? TRIPS[key] : [];
}

/** 이름 거리를 고를 기준 도시 — 묵는 도시, 없으면 여행 이름에 든 도시 */
export function baseCity(city: string | null, tripTitle = "", timezone?: string): string | null {
  if (timezone && timezone !== "Asia/Tokyo") return null;
  if (city && TRIPS[city]) return city;
  return Object.keys(TRIPS).find((c) => tripTitle.includes(c) || (c === "도쿄" && tripTitle.includes("동경"))) ?? null;
}

export function cityOf(pt: { lat: number | null; lng: number | null } | null | undefined): string | null {
  return pt?.lat != null && pt.lng != null ? nearCity({ lat: pt.lat, lng: pt.lng }) : null;
}

/** 골라 넣을 이름들 — 모아 둔 곳이 있는 동네 + 기본 + 당일치기 + 코스가 있는 동네 */
export function titleIdeas(trips: DayTrip[], areas: string[] = [], walks: string[] = []): string[] {
  const near = (list: string[]) => list.map((a) => `${a} 쪽`);
  return [...new Set([...near(areas), ...BASIC, ...trips.map((t) => `${t.name} 당일치기`), ...near(walks)])];
}

/** 적은 이름에 든 당일치기 곳의 안내 ("하코네 당일치기" → 가는 법) */
export function tripHint(title: string, trips: DayTrip[]): string | null {
  // 사카이스지(오사카 시내)·사카이마치(오타루)는 사카이가 아님
  const t = title.replace(/\s/g, "").replace(/사카이(?:스지|마치)/g, "");
  if (!t) return null;
  return trips.find((x) => x.name.split(/[·(]/).some((n) => t.includes(n.replace(/[)\s]/g, "").replace(/(?<=..)온천$/, ""))))?.hint ?? null;
}
