// 일본어 문장 만들기 — 숫자·날짜·시각·인원은 읽는 법이 불규칙해서(산뱌쿠·후츠카·쿠지) 표로.
// 읽기는 한글(가이드 회화와 같은 표기). 화면에 크게 보여주거나 기기 음성으로 들려주는 용.
export type JaPhrase = { local: string; reading: string };

const ONES = ["", "이치", "니", "산", "욘", "고", "로쿠", "나나", "하치", "큐"];
const HUNDRED: Record<number, string> = { 1: "햐쿠", 3: "산뱌쿠", 6: "롯퍄쿠", 8: "핫퍄쿠" };
const THOUSAND: Record<number, string> = { 1: "센", 3: "산젠", 8: "핫센" };

function under10000(n: number): string[] {
  const out: string[] = [];
  const th = Math.floor(n / 1000);
  const hu = Math.floor(n / 100) % 10;
  const te = Math.floor(n / 10) % 10;
  const on = n % 10;
  if (th) out.push(THOUSAND[th] ?? `${ONES[th]}센`);
  if (hu) out.push(HUNDRED[hu] ?? `${ONES[hu]}햐쿠`);
  if (te) out.push(te === 1 ? "쥬" : `${ONES[te]}쥬`);
  if (on) out.push(ONES[on]);
  return out;
}

/** 1980 → "센 큐햐쿠 하치쥬엔" — 계산대에서 들리는 금액 (1억 미만의 정수만) */
export function readYen(n: number): string | null {
  if (!Number.isInteger(n) || n <= 0 || n >= 100_000_000) return null;
  const man = Math.floor(n / 10000);
  const rest = n % 10000;
  const parts: string[] = [];
  if (man) {
    const m = under10000(man);
    // 천만은 '잇센만'
    if (man >= 1000 && man < 2000) m[0] = "잇센";
    parts.push(`${m.join(" ")}만`);
  }
  parts.push(...under10000(rest));
  // 끝자리 4엔은 '욘엔'이 아니라 '요엔'
  if (n % 10 === 4) parts[parts.length - 1] = "요";
  return `${parts.join(" ")}엔`;
}

const PEOPLE_JA = ["", "一人", "二人", "三人", "四人", "五人", "六人", "七人", "八人", "九人", "十人"];
const PEOPLE_KO = ["", "히토리", "후타리", "산닌", "요닌", "고닌", "로쿠닌", "나나닌", "하치닌", "큐닌", "쥬닌"];
export const MAX_PEOPLE = 10;

const HOUR = ["레이지", "이치지", "니지", "산지", "요지", "고지", "로쿠지", "시치지", "하치지", "쿠지", "쥬지", "쥬이치지", "쥬니지"];
const MONTH = ["", "이치", "니", "산", "시", "고", "로쿠", "시치", "하치", "쿠", "쥬", "쥬이치", "쥬니"];
const DAY_SPECIAL: Record<number, string> = {
  1: "츠이타치", 2: "후츠카", 3: "밋카", 4: "욧카", 5: "이츠카", 6: "무이카", 7: "나노카", 8: "요카", 9: "코코노카", 10: "토카",
  14: "쥬욧카", 20: "하츠카", 24: "니쥬욧카",
};
const DAY_ONES = ["", "이치", "니", "산", "", "고", "로쿠", "시치", "하치", "쿠"];

export function readDate(month: number, day: number): string {
  const tens = ["", "쥬", "니쥬", "산쥬"][Math.floor(day / 10)];
  return `${MONTH[month]}가츠 ${DAY_SPECIAL[day] ?? `${tens}${DAY_ONES[day % 10]}니치`}`;
}

/** "19:30" → 午後7時半 / 고고 시치지 한 */
export function jaTime(hhmm: string): JaPhrase {
  const [h, m] = hhmm.split(":").map(Number);
  const pm = h >= 12;
  const h12 = pm && h > 12 ? h - 12 : h;
  // 정오는 '午後12時' 보다 '昼の12時' 가 헷갈리지 않음
  const head = h === 12 ? { local: "昼の", reading: "히루노 " } : pm ? { local: "午後", reading: "고고 " } : { local: "午前", reading: "고젠 " };
  return {
    local: `${head.local}${h12}時${m === 30 ? "半" : ""}`,
    reading: `${head.reading}${HOUR[h12]}${m === 30 ? " 한" : ""}`,
  };
}

/** 예약 부탁 — 전화·카운터에서. iso 가 오늘이면 今日, 내일이면 明日 */
export function reservePhrase(opts: { iso: string; time: string; people: number; today?: string }): JaPhrase {
  const [, mo, d] = opts.iso.split("-").map(Number);
  const diff = opts.today ? Math.round((Date.parse(opts.iso) - Date.parse(opts.today)) / 86_400_000) : NaN;
  const date =
    diff === 0
      ? { local: "今日", reading: "쿄" }
      : diff === 1
        ? { local: "明日", reading: "아시타" }
        : { local: `${mo}月${d}日`, reading: readDate(mo, d) };
  const t = jaTime(opts.time);
  const n = Math.min(MAX_PEOPLE, Math.max(1, opts.people));
  return {
    local: `${date.local}の${t.local}に、${PEOPLE_JA[n]}で予約したいです。空いていますか？`,
    reading: `${date.reading}노 ${t.reading}니, ${PEOPLE_KO[n]}데 요야쿠 시타이데스. 아이테 이마스카?`,
  };
}

export const AVOID_FOODS = [
  { id: "shrimp", ko: "새우", ja: "えび", r: "에비" },
  { id: "crab", ko: "게", ja: "かに", r: "카니" },
  { id: "shell", ko: "조개", ja: "貝", r: "카이" },
  { id: "fish", ko: "생선", ja: "魚", r: "사카나" },
  { id: "raw", ko: "날생선", ja: "生魚", r: "나마자카나" },
  { id: "peanut", ko: "땅콩", ja: "ピーナッツ", r: "피낫츠" },
  { id: "nuts", ko: "견과류", ja: "ナッツ類", r: "낫츠루이" },
  { id: "soba", ko: "메밀", ja: "そば", r: "소바" },
  { id: "wheat", ko: "밀", ja: "小麦", r: "코무기" },
  { id: "egg", ko: "계란", ja: "卵", r: "타마고" },
  { id: "milk", ko: "우유", ja: "牛乳", r: "규뉴" },
  { id: "peach", ko: "복숭아", ja: "桃", r: "모모" },
  { id: "pork", ko: "돼지고기", ja: "豚肉", r: "부타니쿠" },
  { id: "beef", ko: "소고기", ja: "牛肉", r: "규니쿠" },
  { id: "chicken", ko: "닭고기", ja: "鶏肉", r: "토리니쿠" },
  { id: "wasabi", ko: "와사비", ja: "わさび", r: "와사비" },
  { id: "cilantro", ko: "고수", ja: "パクチー", r: "파쿠치" },
] as const;

/** 못 먹는 것 — 알레르기 / 그냥 못 먹음. strict 면 '조금이라도 들어가면 안 돼요' 를 덧붙임 */
export function avoidPhrase(ids: string[], opts: { allergy: boolean; strict: boolean }): JaPhrase | null {
  const list = AVOID_FOODS.filter((f) => ids.includes(f.id));
  if (list.length === 0) return null;
  const ja = list.map((f) => f.ja).join("・");
  const r = list.map((f) => f.r).join(", ");
  const head = opts.allergy
    ? { local: `${ja}のアレルギーがあります。`, reading: `${r}노 아레루기가 아리마스.` }
    : { local: `${ja}が食べられません。`, reading: `${r}가 타베라레마센.` };
  const strict = opts.strict
    ? { local: "少しでも入っていると食べられません。", reading: " 스코시데모 하잇테 이루토 타베라레마센." }
    : { local: "", reading: "" };
  return {
    local: `${head.local}${strict.local}入っていない料理はありますか？`,
    reading: `${head.reading}${strict.reading} 하잇테 이나이 료리와 아리마스카?`,
  };
}
