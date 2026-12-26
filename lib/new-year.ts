// 일본 연말연시(12/29–1/3) — 평소와 다른 것만. 전철 밤샘 운행은 해마다 달라 발표를 확인한 해만 적고, 나머지는 확인하라고만.
import { closedOn } from "@/lib/weekday-notes";

export type YearTip = { key: "train" | "shop" | "sale" | "food" | "cash" | "garbage" | "health" | "shrine"; title: string; body: string };

const KANSAI = ["오사카", "교토", "고베", "나라"];
const KANTO = ["도쿄", "요코하마", "가마쿠라"];

// 2026.12.31 밤 (각 사 2026년 10–12월 발표를 옮긴 기사로 확인)
const NIGHT_2026: { cities: string[]; text: string; short: string }[] = [
  {
    cities: KANSAI,
    text: "오사카 메트로·교토 지하철·한큐·한신은 밤샘 운행이 없어. JR 오사카환상선은 새벽 3시쯤까지 약 10분 간격, 게이한과 긴테쓰는 일부 노선 빼고 밤새 다녀. 난카이도 밤샘·연장 운행이 없으니 스미요시 타이샤는 새해 아침에 — 1/1–3엔 공항급행이 일부 서.",
    short: "메트로·한큐·한신·난카이는 밤샘 운행이 없어. JR 환상선은 새벽 3시쯤까지, 게이한·긴테쓰는 밤새",
  },
  {
    cities: KANTO,
    text: "도쿄 메트로는 밤샘 운행이 없어. JR 은 야마노테선 등 6개 노선, 게이오(신주쿠–다카오산구치)와 게이세이(우에노–나리타)는 밤새 다녀.",
    short: "도쿄 메트로는 밤샘 운행이 없어. JR 야마노테선 등은 밤새",
  },
  { cities: ["나고야"], text: "시영 지하철은 가미이다선 빼고 밤새 약 30분 간격으로 다녀.", short: "시영 지하철이 밤새 약 30분 간격" },
];

/** 연말연시(12/25–1/5)에 공항으로 나가는 날 덧붙일 말 */
export const airportRush = (iso: string): string | null =>
  /-(?:12-(?:2[5-9]|3[01])|01-0[1-5])$/.test(iso)
    ? `연말연시엔 체크인·보안 검색 줄이 길어 — 평소보다 넉넉히.${/-(?:12-3[01]|01-0[1-3])$/.test(iso) ? " 전철도 휴일 시간표니 막차·첫차를 다시 봐." : ""}`
    : null;

const isNewYear = (iso: string) => /-(?:12-(?:29|3[01])|01-0[1-3])$/.test(iso);

/** 여행 날짜 중 연말연시 — 일본 여행이 아니거나 안 겹치면 빈 배열 */
export const newYearDays = (timezone: string, isos: string[]): string[] => (timezone === "Asia/Tokyo" ? isos.filter(isNewYear) : []);

/** 섣달그믐 당일 카드에 바로 보일 한 줄 — 밤에 나갔다 못 돌아오지 않게 */
export const eveNight = (iso: string, city: string | null): string | null =>
  !iso.endsWith("-12-31")
    ? null
    : ((iso.startsWith("2026") && NIGHT_2026.find((n) => city && n.cities.includes(city))?.short) || "밤에 다니는 전철은 노선마다 달라 — 나가기 전에 막차부터 확인");

/** (라이프: 오사카 시내 지점 안내로 확인, 2026.12) 12/30·31 카드에 바로 보일 한 줄 — 새해 첫날까지 있을 때만. days: 남은 newYearDays */
export const stockUp = (iso: string, days: string[], city: string | null, hour = 0): string | null =>
  /-12-3[01]$/.test(iso) && days.some((d) => d.endsWith("-01-01"))
    ? iso.endsWith("31") && hour >= 20
      ? iso.startsWith("2026") && city === "오사카"
        ? "라이프는 문 닫았어 — 1/4 10시에 다시 열어. 그동안은 편의점"
        : "슈퍼는 대부분 닫았어 — 필요한 건 편의점에서"
      : iso.startsWith("2026") && city === "오사카"
      ? `장보기는 ${iso.endsWith("31") ? "오늘" : "내일"} 20시 전에 — 라이프는 1/1–3에 쉬어`
      : `장보기는 ${iso.endsWith("31") ? "오늘 일찍" : "오늘내일"} — 1/1은 문 닫는 슈퍼가 많아`
    : null;

/** days: newYearDays 결과. city: 묵는 도시 (모르면 null) */
export function newYearTips(days: string[], city: string | null): YearTip[] {
  if (days.length === 0) return [];
  const has = (md: string) => days.some((d) => d.endsWith(md));
  const eve = days.find((d) => d.endsWith("-12-31"));
  const night = eve?.startsWith("2026") ? NIGHT_2026.find((n) => city && n.cities.includes(city))?.text : null;
  // 지난 날의 조언("30일까지")은 빼게 — days 는 오늘부터 남은 날
  const before30 = /-12-(?:29|30)$/.test(days[0]);
  const s27 = days.some((d) => d >= "2026-12-29" && d <= "2027-01-03");
  const osaka27 = s27 && city === "오사카";
  /** 오늘부터 셌을 때 그날이 아직 안 지났는지 */
  const until = (md: string) => days[0] <= `${md < "02" ? 2027 : 2026}-${md}`;
  const tips: (YearTip | false)[] = [
    {
      key: "train",
      title: eve ? "전철 — 12/31 밤을 조심" : "전철은 휴일 시간표",
      body: [
        eve && (night ?? "섣달그믐 밤에 다니는 노선은 해마다 달라. 밤에 나갈 거면 역 안내문에서 막차를 먼저 봐."),
        "12/30–1/3은 휴일 시간표라 막차가 평일보다 이를 수 있어.",
        s27 && "신칸센 노조미는 12/25–1/5에 자유석이 없으니 지정석을 미리 — 도쿄에서 내려오는 쪽은 12/29, 도쿄로 가는 쪽은 1/3이 제일 붐벼.",
      ]
        .filter(Boolean)
        .join(" "),
    },
    // 라이프는 1/3까지 쉬어서 1/2·3에도 알려 줌
    osaka27
      ? {
          key: "shop" as const,
          title: until("12-31") ? "장보기는 12/31 20시 전에" : "장보기 — 슈퍼가 쉬는 날",
          body: [
            until("12-31") ? "라이프는 12/31 20시까지 열고 1/1–3은 쭉 쉬어 — 1/4 10시부터." : "라이프는 1/3까지 쉬고 1/4 10시부터 열어.",
            until("01-01") && "간사이 슈퍼는 1/1에 다 쉬어.",
            until("01-02") && "다카시마야·한큐·한신·다이마루 우메다는 1/1–2에 쉬어.",
            until("01-01") && "덴노지 긴테쓰(하루카스)·다이마루 신사이바시는 1/1만 쉬고, 난바 시티는 12/31–1/1, 우메다 루쿠아는 1/1에 쉬어.",
            "편의점은 대부분 열어.",
            until("12-30") && "난바 옆 기즈 시장은 12/28–30 아침 9–12시에 누구나 살 수 있어.",
            "구로몬 시장은 가게마다 다르지만 1/1–3에 쉬는 곳이 많아.",
          ]
            .filter(Boolean)
            .join(" "),
        }
      : has("01-01") && {
          key: "shop",
          title: before30 ? "장보기는 12/30까지" : eve ? "장보기는 12/31 일찍" : "장보기 — 슈퍼가 쉬는 날",
          body: `1/1은 문 닫는 슈퍼가 많아. 백화점은 ${
            s27 ? "1/2까지 쉬는 곳이 늘었어 — 다카시마야·한큐는 1/3, 미쓰코시이세탄은 1/2에 여는 곳이 많아." : "1/1–2에 쉬는 곳이 많아."
          } 편의점은 대부분 열어.`,
        },
    osaka27 && (has("01-02") || has("01-03")) && {
      key: "sale",
      title: has("01-02") ? "새해 첫 세일은 1/2–3" : "백화점 첫 세일은 1/3",
      body: `${has("01-02") ? "1/2에 다이마루 신사이바시(9:30)·난바 시티(10시)가 먼저 열고, " : ""}1/3에 한신(9:30)·한큐 우메다(10시)·다카시마야·다이마루 우메다가 열어. 럭키백(福袋)은 문 여는 시각에 줄이 서고, 면세는 여권을 챙겨.`,
    },
    {
      key: "food",
      title: "작은 식당은 며칠씩 쉬어",
      body: "12/30–1/3에 쉬는 가게가 많고 박물관·미술관도 대개 휴관이야. 가게 문이나 인스타의 年末年始(연말연시) 공지를 봐. 규동·패밀리 레스토랑 체인은 여는 곳이 많아.",
    },
    {
      key: "cash",
      title: before30 ? "현금은 미리" : "현금은 세븐은행 ATM",
      body: `은행 창구는 12/31–1/3에 쉬어. 세븐은행 ATM은 늘 되지만 카드사 점검이 겹칠 수 있으니 ${before30 ? "30일까지 조금 넉넉히 뽑아 둬" : "바닥나기 전에 뽑아 둬"}.`,
    },
    {
      key: "garbage",
      title: "쓰레기 수거가 쉬어",
      body: `1/1–1/3은 대부분 안 걷고, 12/31은 동네마다 달라.${s27 && city === "오사카" ? " 오사카시는 12/31까지 걷고 1/4에 다시 시작해." : ""} 숙소 게시판이나 구청 안내를 봐.`,
    },
    {
      key: "health",
      title: "병원도 쉬어",
      body: "동네 병원은 12/29–1/3에 쉬는 곳이 많아. 먹는 약은 미리 챙기고, 급하면 휴일 급환 진료소(休日急患診療所), 위급하면 119.",
    },
    has("01-01") && {
      key: "shrine",
      title: "새해 첫 참배(初詣)",
      body: "이름난 신사는 1/1–3 낮이 제일 붐벼. 아침 일찍 가거나 동네 작은 신사로 가면 한산해. 뽑은 오미쿠지는 책 모양 버튼 → 읽기에서 뜻을 찾아봐.",
    },
  ];
  return tips.filter((t) => !!t);
}

/** 이때만 쓰는 말 — 물어보기 */
export const YEAR_PHRASES: { local: string; reading: string; ko: string }[] = [
  { local: "年末は何日まで開いていますか？", reading: "넨마츠와 난니치마데 아이테이마스카", ko: "연말엔 며칠까지 열어요?" },
  { local: "年始は何日から開いていますか？", reading: "넨시와 난니치카라 아이테이마스카", ko: "새해엔 며칠부터 열어요?" },
  { local: "福袋はまだありますか？", reading: "후쿠부쿠로와 마다 아리마스카", ko: "후쿠부쿠로(럭키백) 아직 있어요?" },
  { local: "御朱印をお願いします", reading: "고슈인오 오네가이시마스", ko: "고슈인(참배 도장) 부탁해요" },
  { local: "よいお年を", reading: "요이 오토시오", ko: "새해 복 많이 받으세요 — 12/31까지" },
  { local: "あけましておめでとうございます", reading: "아케마시테 오메데토 고자이마스", ko: "새해 복 많이 받으세요 — 1/1부터" },
];
/** 가게 문에 붙는 말 */
export const YEAR_SIGNS: [ja: string, ko: string][] = [
  ["年末年始休業", "연말연시 쉼 — 옆에 적힌 날짜까지"],
  ["元日休業", "1/1만 쉼"],
  ["時短営業", "평소보다 일찍 닫음"],
  ["初売り", "새해 첫 장사 — 세일·럭키백"],
  ["年越しそば", "12/31 밤에 먹는 메밀국수"],
];

export type Shrine = { name: string; ja: string; lat: number; lng: number; note: string };
const s = (name: string, ja: string, lat: number, lng: number, note: string): Shrine => ({ name, ja, lat, lng, note });
// 첫 참배 갈 만한 곳 — 붐비는 큰 곳 하나와 동네에서 걸어갈 만한 곳. 이름은 '명소 모아보기'(city-spots)와 같게 (겹쳐 담지 않게).
// 여닫는 시간은 연말연시에만 달라지고 해마다 발표라 안 적음.
const SHRINES: Record<string, Shrine[]> = {
  오사카: [
    s("스미요시 타이샤", "住吉大社", 34.6126, 135.4937, "오사카에서 제일 붐벼 — 이른 아침에"),
    s("오사카텐만구", "大阪天満宮", 34.6958, 135.5127, "덴진바시스지 상점가와 묶기"),
    s("이쿠타마 신사", "生國魂神社", 34.6645, 135.5127, "난바·우에혼마치에서 걸어갈 거리"),
  ],
  교토: [
    s("후시미 이나리", "伏見稲荷大社", 34.9671, 135.7727, "일본에서 손꼽히게 붐벼 — 해 진 뒤나 이른 아침"),
    s("시모가모 신사", "下鴨神社", 35.039, 135.7729, "숲길을 걸어 들어가"),
    s("기타노 텐만구", "北野天満宮", 35.0313, 135.7351, "학문의 신 — 시험 앞둔 사람이 많아"),
  ],
  도쿄: [
    s("메이지 신궁", "明治神宮", 35.6764, 139.6993, "일본에서 제일 붐벼 — 낮엔 한참 줄 서"),
    s("간다 묘진", "神田明神", 35.702, 139.7679, "아키하바라 옆. 4일부턴 회사 단체로 붐벼"),
    s("네즈 신사", "根津神社", 35.7202, 139.7607, "야네센 골목 산책과 묶기"),
  ],
  후쿠오카: [
    s("다자이후 텐만구", "太宰府天満宮", 33.5215, 130.5349, "규슈에서 손꼽히게 붐벼 — 니시테쓰로 다녀오기"),
    s("구시다 신사", "櫛田神社", 33.593, 130.4105, "하카타 시내에서 걸어갈 거리"),
  ],
  삿포로: [s("홋카이도 신궁", "北海道神宮", 43.0543, 141.3078, "눈길이라 미끄럼 조심 — 마루야마 공원 옆")],
  나고야: [s("아쓰타 신궁", "熱田神宮", 35.1275, 136.9087, "나고야에서 제일 붐벼 — 이른 아침에")],
  고베: [s("이쿠타 신사", "生田神社", 34.6949, 135.1907, "산노미야역에서 걸어서")],
  나라: [s("가스가 타이샤", "春日大社", 34.6814, 135.8484, "석등 늘어선 숲길 — 사슴 조심")],
};

/** 1/1–3 에 있을 때만 */
export const shrinesFor = (days: string[], city: string | null): Shrine[] => (city && days.some((d) => d.slice(5) < "01-04") ? (SHRINES[city] ?? []) : []);

// 2027년 1/1 에도 여는 곳 — 각 시설이 2026–27 로 발표했거나 '연중무휴'로 적어 둔 것만 (2026.12 확인). 해마다 달라 그 해에만 씀.
export type OpenSpot = Shrine & { category: "sight" | "etc" };
const o = (name: string, ja: string, lat: number, lng: number, note: string, category: OpenSpot["category"] = "sight"): OpenSpot => ({ name, ja, lat, lng, note, category });
const OPEN_2027: Record<string, OpenSpot[]> = {
  오사카: [
    o("가이유칸", "海遊館", 34.6545, 135.429, "1/1 9–20시, 1/2·3 8시 반–20시"),
    o("하루카스 300", "あべのハルカス", 34.6459, 135.5139, "연중무휴 9–22시 — 해돋이 표는 매진"),
    o("신세카이·쓰텐카쿠", "通天閣", 34.6525, 135.5063, "1/1 9–19시, 마지막 입장 18시 반"),
    o("덴노지 동물원", "天王寺動物園", 34.651, 135.508, "12/28–31은 쉬고 1/1부터 평소대로"),
    o("도다이지", "東大寺", 34.689, 135.8398, "나라 — 1/1 0–8시 대불전 무료, 창으로 얼굴도 보여"),
    o("린쿠 프리미엄 아웃렛", "りんくうプレミアム・アウトレット", 34.4068, 135.2937, "간사이공항 앞 — 1/1–3 9–20시 새해 세일", "etc"),
  ],
};
/** 1/1 에 있을 때만 */
export const openSpots = (days: string[], city: string | null): OpenSpot[] => (city && days.includes("2027-01-01") ? (OPEN_2027[city] ?? []) : []);

// 이 카드가 메모에 적는 줄 — "휴무: 12/31, 1/2". 사용자가 적은 다른 휴무 줄("휴무: 화")은 안 건드림.
const OWN = /^휴무: \d{1,2}\/\d{1,2}(?:, \d{1,2}\/\d{1,2})*$/;
const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const ownDates = (notes: string | null) =>
  (notes ?? "").split("\n").find((l) => OWN.test(l.trim()))?.trim().slice(4).split(", ") ?? [];

/** 그날 쉬는지 — own: 이 카드에서 적은 것이라 다시 눌러 지울 수 있음 */
export function closedMark(notes: string | null, iso: string): { closed: boolean; own: boolean } {
  return { closed: closedOn(notes, iso), own: ownDates(notes).includes(md(iso)) };
}

export function toggleClosedDate(notes: string | null, iso: string): string {
  const day = md(iso);
  const cur = ownDates(notes);
  const next = cur.includes(day) ? cur.filter((d) => d !== day) : [...cur, day];
  const rest = (notes ?? "").split("\n").filter((l) => !OWN.test(l.trim()));
  return [...rest, next.length > 0 ? `휴무: ${next.join(", ")}` : ""].filter((l, i, a) => l !== "" || (i > 0 && i < a.length - 1)).join("\n").trim();
}
