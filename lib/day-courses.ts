// 하루 코스 — "하코네 당일치기"·"우에노 쪽" 이라고만 적은 날을 순서·시각까지 한 번에 채우기.
// 곳은 lib/city-spots 의 명소에서, 시각은 대략 (점심·이동 시간을 끼워 둔 것). 교통은 잘 안 바뀌는 것만.
import { areasIn } from "@/lib/areas";
import { citySpots, hasSpot, spotNotes, type CitySpot } from "@/lib/city-spots";
import { shutYearEnd } from "@/lib/year-end";
import { closedOn } from "@/lib/weekday-notes";

type Course = { name: string; /** 하루 이름에서 찾을 동네 (lib/areas) */ towns: string[]; /** 도시 안 반나절 코스면 그 도시 */ city?: string; how: string; stops: [spot: string, start: string][] };

export const COURSES: Course[] = [
  { name: "가마쿠라·에노시마", towns: ["가마쿠라", "에노시마"], how: "가마쿠라역에서 에노덴으로 하세역, 다시 에노시마역 순서로. 섬에서 노을까지", stops: [["쓰루가오카 하치만구", "10:00"], ["가마쿠라 대불", "12:30"], ["하세데라", "13:30"], ["에노시마 신사", "15:30"], ["에노시마 시캔들", "16:30"]] },
  { name: "요코하마", towns: ["요코하마"], how: "차이나타운에서 바닷가를 따라 걸으면 아카렌가까지 이어져. 야경은 해 지고 나서", stops: [["산케이엔", "10:30"], ["요코하마 차이나타운", "13:00"], ["야마시타 공원", "14:30"], ["컵누들 박물관", "15:30"], ["아카렌가 창고", "17:30"]] },
  { name: "하코네", towns: ["하코네"], how: "등산열차 → 케이블카 → 로프웨이 → 유람선 → 버스로 한 바퀴. 로프웨이가 멈추면 버스로 돌아가", stops: [["조각의 숲 미술관", "10:30"], ["오와쿠다니", "13:00"], ["하코네 신사", "15:00"], ["하코네유모토", "17:00"]] },
  { name: "닛코", towns: ["닛코"], how: "역에서 버스로 도쇼구까지, 오후에 폭포로. 돌아오는 특급은 미리 자리 잡기", stops: [["신쿄", "10:30"], ["닛코 도쇼구", "10:50"], ["게곤 폭포", "14:30"]] },
  { name: "가와구치코", towns: ["가와구치코"], how: "후지산은 아침이 잘 보여 — 파고다부터. 돌아오는 고속버스는 막힐 때가 많아", stops: [["추레이토 파고다", "09:30"], ["오시노 핫카이", "12:00"], ["오이시 공원", "14:30"]] },
  { name: "가와고에", towns: ["가와고에"], how: "역에서 거리까지 걸어서 20분, 버스도 많아. 늦게 출발해도 돼", stops: [["구라즈쿠리 거리", "11:00"], ["가와고에 히카와 신사", "13:30"]] },
  { name: "다카오산", towns: ["다카오산"], how: "올라갈 땐 케이블카, 내려올 땐 걸어도 좋아. 내려와서 역 옆 온천", stops: [["다카오산 약왕원", "10:30"], ["다카오산 온천", "14:00"]] },
  { name: "나라", towns: ["나라"], how: "긴테쓰 나라역에서 모두 걸어서. 공원 안이라 앉아 쉴 곳이 많아", stops: [["고후쿠지", "10:00"], ["도다이지", "11:00"], ["가스가타이샤", "13:30"], ["나라마치", "15:00"]] },
  { name: "고베", towns: ["고베"], how: "신고베역에서 로프웨이로 올라가 내려오며 기타노, 해 질 때 항구로", stops: [["누노비키 허브원", "10:30"], ["기타노 이진칸", "13:30"], ["난킨마치", "15:30"], ["메리켄 파크", "17:30"]] },
  { name: "히메지", towns: ["히메지"], how: "역에서 성까지 곧장 걸어서 15분쯤", stops: [["히메지성", "10:00"], ["고코엔", "12:30"]] },
  { name: "우지", towns: ["우지"], how: "강을 사이에 두고 두 곳 다 걸어서. 사이에 말차 가게", stops: [["뵤도인", "10:00"], ["우지가미 신사", "12:30"]] },
  { name: "고야산", towns: ["고야산"], how: "케이블카로 올라가 산 위 버스로. 오쿠노인은 해 지기 전에", stops: [["단조가란", "10:30"], ["곤고부지", "11:30"], ["오쿠노인", "14:00"]] },
  { name: "아리마 온천", towns: ["아리마"], how: "작은 마을이라 다 걸어서. 두 온천 사이에 점심과 골목 구경", stops: [["아리마 금탕", "11:00"], ["아리마 은탕", "14:30"]] },
  { name: "미노오", towns: ["미노오"], how: "버스로 가쓰오지까지 올라가 폭포까지 한 시간쯤 걸어 내려오면 한큐 미노오역. 버스가 드물어 시간표 먼저 — 짧게 갈 거면 역에서 폭포만", stops: [["가쓰오지", "10:30"], ["미노오 폭포", "13:00"]] },
  { name: "사카이", towns: ["사카이"], how: "사카이히가시역에서 시작 — 전망 로비, 고분, 칼 가게 순서로. 사이는 전철·버스 한두 정거장", stops: [["사카이 시청 전망 로비", "10:30"], ["다이센 고분", "11:30"], ["사카이 전통산업회관", "14:00"]] },
  { name: "와카야마", towns: ["와카야마"], how: "어시장까지는 버스가 드물어 시간표 먼저. 점심 먹고 돌아와 성으로", stops: [["구로시오 시장", "11:30"], ["와카야마성", "14:30"]] },
  { name: "다자이후", towns: ["다자이후"], how: "역에서 참배길로 바로 이어져. 박물관은 덴만구 옆 에스컬레이터로", stops: [["다자이후 덴만구", "10:30"], ["규슈 국립박물관", "13:00"]] },
  { name: "유후인", towns: ["유후인"], how: "역에서 가게 길을 따라 호수까지 걸어서 25분쯤", stops: [["유노쓰보 거리", "11:00"], ["긴린코 호수", "13:30"]] },
  { name: "오타루", towns: ["오타루"], how: "미나미오타루역에서 내려 가게 거리를 지나 운하 쪽으로 걸으면 한 방향", stops: [["사카이마치 거리", "14:00"], ["오타루 운하", "16:30"]] },
  // 도시 안 — 걸어서 이어지는 반나절
  { name: "우에노·야나카", city: "도쿄", towns: ["우에노", "야나카"], how: "박물관에서 공원을 지나 야나카까지 걸어서 20분쯤. 골목 가게는 오후에", stops: [["도쿄 국립박물관", "10:00"], ["우에노 공원", "12:30"], ["야나카 긴자", "14:00"]] },
  { name: "아사쿠사", city: "도쿄", towns: ["아사쿠사", "오시아게"], how: "강을 건너 스카이트리까지 걸어서 20분쯤", stops: [["센소지", "09:00"], ["도쿄 스카이트리", "11:00"]] },
  { name: "하라주쿠·시부야", city: "도쿄", towns: ["하라주쿠", "오모테산도", "시부야"], how: "신궁 숲에서 오모테산도를 따라 걷고, 노을은 시부야에서 — 표는 미리", stops: [["메이지 신궁", "10:00"], ["네즈 미술관", "13:00"], ["시부야 스카이", "16:30"]] },
  { name: "기치조지", city: "도쿄", towns: ["기치조지"], how: "미술관에서 공원을 가로질러 역까지 걸어서 15분쯤", stops: [["지브리 미술관", "10:00"], ["이노카시라 공원", "12:30"]] },
  { name: "신주쿠", city: "도쿄", towns: ["신주쿠"], how: "낮엔 정원, 해 질 때 전망대. 역을 가로지르니 넉넉히", stops: [["신주쿠 교엔", "13:00"], ["도쿄도청 전망대", "16:30"]] },
  { name: "쓰키지·하마리큐", city: "도쿄", towns: ["쓰키지"], how: "아침 먹고 정원까지 걸어서 15분쯤", stops: [["쓰키지 장외시장", "09:00"], ["하마리큐 정원", "10:30"]] },
  { name: "덴노지·신세카이", city: "오사카", towns: ["덴노지", "신세카이"], how: "신세카이에서 공원을 지나 덴노지까지 걸어서 15분쯤", stops: [["신세카이·쓰텐카쿠", "15:00"], ["하루카스 300", "17:00"]] },
  { name: "난바·도톤보리", city: "오사카", towns: ["난바", "도톤보리"], how: "시장은 오전, 간판은 해 진 뒤 — 사이엔 신사이바시에서 쇼핑", stops: [["구로몬 시장", "10:30"], ["도톤보리", "18:00"]] },
  { name: "덴마·우메다", city: "오사카", towns: ["덴진바시", "우메다"], how: "상점가에서 카페 골목을 지나 우메다까지 서쪽으로", stops: [["덴진바시스지 상점가", "11:00"], ["나카자키초", "14:00"], ["우메다 스카이빌딩", "16:30"]] },
  { name: "히가시야마·기온", city: "교토", towns: ["히가시야마", "기온"], how: "언덕 위 기요미즈데라에서 산넨자카로 내려오면 기온까지 걸어서", stops: [["기요미즈데라", "08:00"], ["니시키 시장", "11:30"], ["기온 하나미코지", "16:30"]] },
  { name: "다카야마", towns: ["다카야마"], how: "아침시장이 정오 무렵 끝나니 첫 특급으로", stops: [["미야가와 아침시장", "11:00"], ["산마치 옛 거리", "12:30"]] },
];

/** 그날만의 길 안내 — 발표된 운휴 날짜만 */
const DETOURS: { course: string; from: string; to: string; text: string }[] = [
  { course: "하코네", from: "2027-01-12", to: "2027-02-26", text: "이날은 로프웨이가 오와쿠다니–도겐다이 사이를 점검으로 쉬고 대신 버스가 다녀" },
];
export const detourOn = (course: string, iso: string): string | null => DETOURS.find((x) => x.course === course && iso >= x.from && iso <= x.to)?.text ?? null;

export type CourseStop = { spot: CitySpot; start: string };

/** 하루 이름에 맞는 코스 ("하코네 당일치기" → 하코네 한 바퀴) */
export function courseFor(title: string | null | undefined): { name: string; how: string; stops: CourseStop[] } | null {
  const towns = areasIn(title).map((a) => a.name);
  const c = COURSES.find((x) => x.towns.some((t) => towns.includes(t)));
  return c ? build(c) : null;
}

function build(c: Course) {
  const spots = (c.city ? [c.city] : c.towns).flatMap(citySpots);
  return {
    name: c.name,
    how: c.how,
    stops: c.stops.flatMap(([name, start]) => {
      const spot = spots.find((s) => s.name === name);
      return spot ? [{ spot, start }] : [];
    }),
  };
}

/** 도시 안 반나절 코스의 동네 이름 — 하루 이름 고를 거리 ("우에노 쪽") */
export function walksIn(city: string | null): string[] {
  return COURSES.filter((c) => city != null && c.city === city).map((c) => c.towns[0]);
}

/** 그날 쉬는 코스의 곳 — 이름 붙일 때 미리 ("우에노 쪽"을 월요일에 적으면 박물관 휴무) */
export function shutOn(title: string | null | undefined, iso: string): string[] {
  return (courseFor(title)?.stops ?? []).filter((x) => closedOn(spotNotes(x.spot), iso) || shutYearEnd(x.spot.ja, iso)).map((x) => x.spot.name);
}

/** 아직 안 간 코스 — 빈 날에 권할 것. title 은 그날 붙일 이름. trips: 그 도시에서 가는 당일치기 곳 이름 */
export function freshCourses(
  city: string | null,
  trips: string[],
  placed: Parameters<typeof hasSpot>[1],
  titles: (string | null)[],
): { title: string; course: NonNullable<ReturnType<typeof courseFor>> }[] {
  if (!city) return [];
  const near = areasIn(trips.join(" ")).map((a) => a.name);
  const used = new Set(titles.map((t) => courseFor(t)?.name));
  return COURSES.filter((c) => (c.city ? c.city === city : c.towns.some((t) => near.includes(t))) && !used.has(c.name))
    .map((c) => ({ title: c.city ? `${c.towns[0]} 쪽` : `${c.name} 당일치기`, course: build(c), walk: !!c.city }))
    .filter((x) => !x.course.stops.some((s) => hasSpot(s.spot, placed)))
    .sort((a, b) => Number(b.walk) - Number(a.walk))
    .map(({ title, course }) => ({ title, course }));
}
