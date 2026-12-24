// 일본 연말연시(12/29–1/3) — 평소와 다른 것만. 전철 밤샘 운행은 해마다 달라 발표를 확인한 해만 적고, 나머지는 확인하라고만.
import { closedOn } from "@/lib/weekday-notes";

export type YearTip = { key: "train" | "shop" | "food" | "cash" | "garbage" | "health" | "shrine"; title: string; body: string };

const KANSAI = ["오사카", "교토", "고베", "나라"];
const KANTO = ["도쿄", "요코하마", "가마쿠라"];

// 2026.12.31 밤 (각 사 2026년 10–12월 발표를 옮긴 기사로 확인)
const NIGHT_2026: { cities: string[]; text: string }[] = [
  {
    cities: KANSAI,
    text: "오사카 메트로·교토 지하철·한큐·한신은 밤샘 운행이 없어. JR 오사카환상선은 새벽 3시쯤까지 약 10분 간격, 게이한과 긴테쓰는 일부 노선 빼고 밤새 다녀.",
  },
  {
    cities: KANTO,
    text: "도쿄 메트로는 밤샘 운행이 없어. JR 은 야마노테선 등 6개 노선, 게이오(신주쿠–다카오산구치)와 게이세이(우에노–나리타)는 밤새 다녀.",
  },
  { cities: ["나고야"], text: "시영 지하철은 가미이다선 빼고 밤새 약 30분 간격으로 다녀." },
];

const isNewYear = (iso: string) => /-(?:12-(?:29|3[01])|01-0[1-3])$/.test(iso);

/** 여행 날짜 중 연말연시 — 일본 여행이 아니거나 안 겹치면 빈 배열 */
export const newYearDays = (timezone: string, isos: string[]): string[] => (timezone === "Asia/Tokyo" ? isos.filter(isNewYear) : []);

/** days: newYearDays 결과. city: 묵는 도시 (모르면 null) */
export function newYearTips(days: string[], city: string | null): YearTip[] {
  if (days.length === 0) return [];
  const has = (md: string) => days.some((d) => d.endsWith(md));
  const eve = days.find((d) => d.endsWith("-12-31"));
  const night = eve?.startsWith("2026") ? NIGHT_2026.find((n) => city && n.cities.includes(city))?.text : null;
  const s27 = days.some((d) => d >= "2026-12-29" && d <= "2027-01-03");
  const tips: (YearTip | false)[] = [
    {
      key: "train",
      title: eve ? "전철 — 12/31 밤을 조심" : "전철은 휴일 시간표",
      body: [
        eve && (night ?? "섣달그믐 밤에 다니는 노선은 해마다 달라. 밤에 나갈 거면 역 안내문에서 막차를 먼저 봐."),
        "12/30–1/3은 휴일 시간표라 막차가 평일보다 이를 수 있어.",
      ]
        .filter(Boolean)
        .join(" "),
    },
    has("01-01") && {
      key: "shop",
      title: "장보기는 12/30까지",
      body: `1/1은 문 닫는 슈퍼가 많아. 백화점은 ${
        s27 ? "1/2까지 쉬는 곳이 늘었어 — 다카시마야·다이마루·한큐 우메다는 1/3, 미쓰코시이세탄은 1/2에 열어." : "1/1–2에 쉬는 곳이 많아."
      } 편의점은 대부분 열어.`,
    },
    {
      key: "food",
      title: "작은 식당은 며칠씩 쉬어",
      body: "12/30–1/3에 쉬는 가게가 많고 박물관·미술관도 대개 휴관이야. 가게 문이나 인스타의 年末年始(연말연시) 공지를 봐. 규동·패밀리 레스토랑 체인은 여는 곳이 많아.",
    },
    {
      key: "cash",
      title: "현금은 미리",
      body: "은행 창구는 12/31–1/3에 쉬어. 세븐은행 ATM은 늘 되지만 카드사 점검이 겹칠 수 있으니 30일까지 조금 넉넉히 뽑아 둬.",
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
      body: "이름난 신사는 1/1–3 낮이 제일 붐벼. 아침 일찍 가거나 동네 작은 신사로 가면 한산해.",
    },
  ];
  return tips.filter((t) => !!t);
}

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
