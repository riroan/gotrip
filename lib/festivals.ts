// 여행 기간에 걸리는 축제·스모·벼룩시장 — 날짜 규칙이 오래 그대로인 것 (해마다 발표되는 불꽃축제 등은 뺌).
// 겨울 불빛 축제는 해마다 날짜가 달라 발표를 확인한 해만 dates 로 적음 — 다음 겨울 것은 그때 추가.
// 비·행사 사정으로 바뀔 수 있어서 화면에서는 늘 "가기 전에 확인" 과 같이 보여 줌.
import type { PrepStep } from "@/lib/pretrip-timeline";

/** 날짜 규칙: 고정 [월,일,(끝 월,끝 일)] · 그해만 {dates: [시작, 끝]} · n째 요일 {m, nth(-1=마지막), wd, before: 며칠 전부터} · 매월 {days} / {nths, wd} */
type Rule =
  | { on: [number, number, number?, number?] }
  | { dates: [string, string] }
  | { m: number; nth: number; wd: number; from?: number; to?: number }
  | { monthly: number[] }
  | { nths: number[]; wd: number };

export type Festival = {
  name: string;
  ja: string;
  /** 어디 묵을 때 보여 줄지 (당일로 다녀올 거리) */
  near: string[];
  lat: number;
  lng: number;
  note: string;
  rule: Rule;
};

const [SUN, MON, SAT] = [0, 1, 6];
const KANSAI = ["오사카", "교토"];
const f = (name: string, ja: string, near: string[], lat: number, lng: number, note: string, rule: Rule): Festival => ({ name, ja, near, lat, lng, note, rule });

export const FESTIVALS: Festival[] = [
  // 도쿄
  f("산자 마쓰리", "三社祭 浅草神社", ["도쿄"], 35.7151, 139.7975, "아사쿠사가 가마로 꽉 차 — 일요일이 절정", { m: 5, nth: 3, wd: SUN, from: -2 }),
  f("스미다강 불꽃축제", "隅田川花火大会", ["도쿄"], 35.7128, 139.8025, "저녁엔 아사쿠사역이 막혀 — 한 정거장 전에 내려", { m: 7, nth: -1, wd: SAT }),
  f("고엔지 아와오도리", "高円寺阿波おどり", ["도쿄"], 35.7053, 139.6497, "저녁 거리 춤 — 역 주변이 통째로 무대", { m: 8, nth: 4, wd: SUN, from: -1 }),
  f("도쿄 마라톤", "東京マラソン", ["도쿄"], 35.6896, 139.6917, "도심 길이 오후까지 막혀 — 버스 대신 지하철", { m: 3, nth: 1, wd: SUN }),
  f("스모 대회(도쿄)", "両国国技館 大相撲", ["도쿄"], 35.6969, 139.7934, "보름 동안 날마다 — 표는 한 달쯤 전에 풀려", { m: 1, nth: 2, wd: SUN, to: 14 }),
  f("스모 대회(도쿄)", "両国国技館 大相撲", ["도쿄"], 35.6969, 139.7934, "보름 동안 날마다 — 표는 한 달쯤 전에 풀려", { m: 5, nth: 2, wd: SUN, to: 14 }),
  f("스모 대회(도쿄)", "両国国技館 大相撲", ["도쿄"], 35.6969, 139.7934, "보름 동안 날마다 — 표는 한 달쯤 전에 풀려", { m: 9, nth: 2, wd: SUN, to: 14 }),
  f("하고이타 시장", "羽子板市 浅草寺", ["도쿄"], 35.7148, 139.7967, "센소지 앞 연말 장식 시장", { on: [12, 17, 12, 19] }),
  f("세타가야 보로이치", "世田谷ボロ市", ["도쿄"], 35.6433, 139.6474, "400년 넘은 벼룩시장 — 오전이 덜 붐벼", { on: [12, 15, 12, 16] }),
  f("세타가야 보로이치", "世田谷ボロ市", ["도쿄"], 35.6433, 139.6474, "400년 넘은 벼룩시장 — 오전이 덜 붐벼", { on: [1, 15, 1, 16] }),
  f("하코네 역전마라톤", "箱根駅伝", ["도쿄"], 35.2324, 139.1069, "하코네 길이 막히는 날 — 당일치기는 피해", { on: [1, 2, 1, 3] }),
  f("닛코 도쇼구 봄 축제", "日光東照宮 春季例大祭", ["도쿄"], 36.7581, 139.5989, "무사 행렬 — 닛코 당일치기를 이날로", { on: [5, 17, 5, 18] }),
  f("가와고에 마쓰리", "川越まつり", ["도쿄"], 35.9251, 139.4858, "수레끼리 마주치는 저녁이 볼거리", { m: 10, nth: 3, wd: SUN, from: -1 }),
  f("오에도 골동시장", "大江戸骨董市 東京国際フォーラム", ["도쿄"], 35.6769, 139.7638, "도쿄국제포럼 마당 — 비 오면 쉬고, 다른 행사로 바뀌는 날도 있어", { nths: [1, 3], wd: SUN }),
  // 오사카·교토
  f("도카에비스", "今宮戎神社 十日戎", ["오사카"], 34.6536, 135.5025, "장사 잘되길 비는 축제 — 밤까지 노점", { on: [1, 9, 1, 11] }),
  f("스모 대회(오사카)", "エディオンアリーナ大阪 大相撲", KANSAI, 34.6628, 135.4982, "난바에서 걸어서 — 표는 한 달쯤 전에 풀려", { m: 3, nth: 2, wd: SUN, to: 14 }),
  f("덴진 마쓰리", "天神祭 大阪天満宮", KANSAI, 34.6961, 135.5127, "25일 저녁 배 행렬과 불꽃", { on: [7, 24, 7, 25] }),
  f("스미요시 마쓰리", "住吉大社 住吉祭", ["오사카"], 34.6126, 135.4929, "오사카 여름의 마지막 큰 축제", { on: [7, 30, 8, 1] }),
  f("기시와다 단지리", "岸和田だんじり祭", ["오사카"], 34.4591, 135.3698, "수레가 달리며 모퉁이를 도는 축제", { m: 9, nth: 3, wd: MON, from: -2, to: -1 }),
  f("시텐노지 벼룩시장", "四天王寺 大師会・太子会", KANSAI, 34.6534, 135.5164, "덴노지, 매달 21·22일 — 절 마당에 골동품·헌옷", { monthly: [21, 22] }),
  f("도지 벼룩시장", "東寺 弘法市", KANSAI, 34.9806, 135.7478, "교토역 남쪽, 매달 21일 — 오전에 물건이 많아", { monthly: [21] }),
  f("기타노 덴만구 벼룩시장", "北野天満宮 天神市", KANSAI, 35.0314, 135.7351, "교토, 매달 25일 — 해 지면 등불", { monthly: [25] }),
  f("아오이 마쓰리", "葵祭 京都御所", KANSAI, 35.0254, 135.7621, "교토 — 헤이안 옷차림 행렬, 비 오면 다음 날", { on: [5, 15] }),
  f("기온 마쓰리 전야", "祇園祭 宵山", KANSAI, 35.0037, 135.7596, "교토 — 저녁 노점과 등불 수레, 아주 붐벼", { on: [7, 14, 7, 16] }),
  f("기온 마쓰리 행렬", "祇園祭 山鉾巡行", KANSAI, 35.0037, 135.7596, "교토 — 오전 수레 행렬, 버스가 돌아가", { on: [7, 17] }),
  f("고잔 오쿠리비", "五山送り火", KANSAI, 35.0301, 135.7716, "교토 — 저녁 8시 산에 불 글자, 가모강 삼각주에서 잘 보여", { on: [8, 16] }),
  f("지다이 마쓰리", "時代祭 平安神宮", KANSAI, 35.016, 135.7824, "교토 — 시대별 옷차림 행렬, 비 오면 다음 날", { on: [10, 22] }),
  f("도다이지 오미즈토리", "東大寺二月堂 修二会", KANSAI, 34.6894, 135.8443, "나라 — 해 지면 큰 횃불, 12일은 너무 붐벼", { on: [3, 1, 3, 14] }),
  f("와카쿠사산 태우기", "若草山焼き", KANSAI, 34.6893, 135.8517, "나라 — 저녁에 산을 통째로 태워", { m: 1, nth: 4, wd: SAT }),
  f("나다 겐카 마쓰리", "灘のけんか祭り 松原八幡神社", ["오사카"], 34.7945, 134.7319, "히메지 — 가마끼리 부딪치는 축제", { on: [10, 14, 10, 15] }),
  // 겨울 불빛 2026–27
  f("미도스지 일루미네이션", "御堂筋イルミネーション 淀屋橋", KANSAI, 34.6925, 135.5013, "우메다에서 난바까지 가로수가 빛나 — 17시쯤부터 걷기 좋아", { dates: ["2026-11-03", "2026-12-31"] }),
  f("오사카 빛의 르네상스", "OSAKA光のルネサンス 大阪市役所", KANSAI, 34.6939, 135.502, "시청에서 나카노시마 공원까지 — 벽에 비추는 영상이 볼거리", { dates: ["2026-12-11", "2026-12-25"] }),
  f("우메다 스카이빌딩 크리스마스", "梅田スカイビル クリスマス", KANSAI, 34.7053, 135.4896, "큰 트리와 크리스마스 마켓 — 저녁엔 붐벼", { dates: ["2026-11-13", "2026-12-25"] }),
  f("고베 루미나리에", "神戸ルミナリエ 東遊園地", KANSAI, 34.6879, 135.1955, "고베 — 해 질 녘부터 21:30, 메리켄파크 일부만 유료", { dates: ["2027-01-29", "2027-02-07"] }),
  f("마루노우치 일루미네이션", "丸の内仲通り", ["도쿄"], 35.6785, 139.7636, "도쿄역 앞 1.2km 가로수길 — 16시부터 23시(12월은 24시)", { dates: ["2026-11-12", "2027-02-14"] }),
  f("에비스 가든플레이스 일루미네이션", "恵比寿ガーデンプレイス", ["도쿄"], 35.6421, 139.7135, "커다란 바카라 샹들리에 — 16시부터 23시", { dates: ["2026-11-14", "2027-02-28"] }),
  f("하카타역 크리스마스 마켓", "JR博多駅前広場", ["후쿠오카"], 33.5902, 130.4197, "역 앞 광장 — 평일 16시, 주말 12시부터", { dates: ["2026-11-07", "2026-12-25"] }),
  f("삿포로 화이트 일루미네이션", "さっぽろホワイトイルミネーション 大通公園", ["삿포로"], 43.0606, 141.3525, "오도리 공원 1·3초메가 중심 — 역 앞 길은 2월 11일까지", { dates: ["2026-11-20", "2026-12-25"] }),
  f("나바나노사토 일루미네이션", "なばなの里", ["나고야"], 35.0953, 136.6997, "나가시마역에서 버스 10분 — 꽃밭이 통째로 빛나, 1/6·7은 쉬어", { dates: ["2026-10-17", "2027-05-31"] }),
  // 후쿠오카
  f("하카타 돈타쿠", "博多どんたく", ["후쿠오카"], 33.5902, 130.4017, "연휴 한가운데 퍼레이드 — 숙소가 비싸", { on: [5, 3, 5, 4] }),
  f("하카타 기온 야마카사", "博多祇園山笠 櫛田神社", ["후쿠오카"], 33.593, 130.4105, "15일 새벽 5시 직전 출발이 절정", { on: [7, 1, 7, 15] }),
  f("호조야", "筥崎宮 放生会", ["후쿠오카"], 33.6147, 130.4235, "하코자키궁 참배길에 노점 수백 개", { on: [9, 12, 9, 18] }),
  f("스모 대회(후쿠오카)", "福岡国際センター 大相撲", ["후쿠오카"], 33.6042, 130.4024, "보름 동안 날마다 — 표는 한 달쯤 전에 풀려", { m: 11, nth: 2, wd: SUN, to: 14 }),
  // 삿포로·나고야
  f("삿포로 눈축제", "さっぽろ雪まつり 大通会場", ["삿포로"], 43.06, 141.3467, "눈 조각은 밤 조명 때 — 숙소는 몇 달 전에", { on: [2, 4, 2, 11] }),
  f("홋카이도 신궁 축제", "北海道神宮例祭", ["삿포로"], 43.0543, 141.3078, "나카지마 공원에 노점이 길게", { on: [6, 14, 6, 16] }),
  f("스모 대회(나고야)", "大相撲名古屋場所 IGアリーナ", ["나고야"], 35.1889, 136.9036, "보름 동안 날마다 — 표는 미리", { m: 7, nth: 2, wd: SUN, to: 14 }),
  f("이누야마 마쓰리", "犬山祭", ["나고야"], 35.3834, 136.9393, "벚꽃 아래 수레, 밤엔 등불 365개", { m: 4, nth: 1, wd: SUN, from: -1 }),
  f("다카야마 봄 축제", "春の高山祭", ["나고야"], 36.1408, 137.2606, "숙소가 일찍 차 — 당일치기도 표는 미리", { on: [4, 14, 4, 15] }),
  f("다카야마 가을 축제", "秋の高山祭", ["나고야"], 36.1477, 137.2582, "밤에 등불 단 수레 행렬", { on: [10, 9, 10, 10] }),
  f("아쓰타 마쓰리", "熱田まつり", ["나고야"], 35.1275, 136.9087, "저녁 등불과 불꽃", { on: [6, 5] }),
];

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

function nthWeekday(y: number, m: number, nth: number, wd: number): number {
  if (nth > 0) {
    const first = new Date(utc(y, m, 1)).getUTCDay();
    return utc(y, m, 1 + ((wd - first + 7) % 7) + (nth - 1) * 7);
  }
  const end = utc(y, m + 1, 0);
  return end - ((new Date(end).getUTCDay() - wd + 7) % 7) * DAY;
}

/** 그날 하는지 — 하면 그 회차의 시작·끝 */
function spanOn(rule: Rule, iso: string): { from: string; to: string } | null {
  const t = Date.parse(`${iso}T00:00:00Z`);
  const [y, , d] = iso.split("-").map(Number);
  const day = (from: number, to = from) => (t >= from && t <= to ? { from: new Date(from).toISOString().slice(0, 10), to: new Date(to).toISOString().slice(0, 10) } : null);
  if ("dates" in rule) return iso >= rule.dates[0] && iso <= rule.dates[1] ? { from: rule.dates[0], to: rule.dates[1] } : null;
  if ("monthly" in rule) return rule.monthly.includes(d) ? day(t) : null;
  if ("nths" in rule) return new Date(t).getUTCDay() === rule.wd && rule.nths.includes(Math.ceil(d / 7)) ? day(t) : null;
  if ("on" in rule) {
    const [m1, d1, m2 = m1, d2 = d1] = rule.on;
    return day(utc(y, m1, d1), utc(y, m2, d2));
  }
  const base = nthWeekday(y, rule.m, rule.nth, rule.wd);
  return day(base + (rule.from ?? 0) * DAY, base + (rule.to ?? 0) * DAY);
}

export type FestivalDay = Festival & { from: string; to: string };

/** 그 도시에 묵는 날 하는 것 */
export function festivalsOn(city: string | null, iso: string): FestivalDay[] {
  if (!city) return [];
  return FESTIVALS.flatMap((x) => {
    const s = x.near.includes(city) ? spanOn(x.rule, iso) : null;
    return s ? [{ ...x, ...s }] : [];
  });
}

/** 여행 날들에 걸리는 것 — 여러 날 하는 건 여행과 겹치는 만큼 한 줄로, 이른 순 */
export function festivalsIn(isos: string[], cityOn: (iso: string) => string | null): FestivalDay[] {
  const out: FestivalDay[] = [];
  for (const iso of isos)
    for (const x of festivalsOn(cityOn(iso), iso)) {
      // 이어지는 날(21·22일 시장 포함)은 한 줄로
      const same = out.find((o) => o.name === x.name && Date.parse(iso) - Date.parse(o.to) === DAY);
      if (same) same.to = iso;
      else out.push({ ...x, from: iso, to: iso });
    }
  return out;
}

/** 스모를 담아 둔 여행 — 표는 개막 다섯 주쯤 전에 풀려 금방 나감. 담지 않았으면 재촉하지 않음 */
export function sumoStep(places: { name: string }[], startDate: string, endDate: string): PrepStep[] {
  const saved = FESTIVALS.filter((x) => x.name.startsWith("스모") && places.some((p) => p.name === x.name));
  const start = Date.parse(`${startDate.slice(0, 10)}T00:00:00Z`);
  for (let t = start; t <= Date.parse(`${endDate.slice(0, 10)}T00:00:00Z`); t += DAY)
    for (const x of saved) {
      const s = spanOn(x.rule, new Date(t).toISOString().slice(0, 10));
      if (!s) continue;
      const before = Math.round((start - Date.parse(s.from)) / DAY) + 35;
      return before > 0 ? [{ before, text: "스모 표 — 개막 한 달쯤 전에 풀려, 일본스모협회 사이트에서 판매 시작일 확인", keywords: ["스모"] }] : [];
    }
  return [];
}
