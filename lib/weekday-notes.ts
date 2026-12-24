// 메모 속 요일 규칙 읽기 — 일본 한 달 살기에서 요일로 돌아가는 것들.
// 1) 여행 메모의 "쓰레기 — 타는 쓰레기: 월·목" 줄에서 요일별 배출 일정.
// 한 달 살기 틀(trip-notes)이 이 형식으로 칸을 만들어 둠. 일본은 아침 8시까지 내놓아야 해서
// Today 에 "오늘 아침" / 저녁엔 "내일 아침" 으로 미리 알려 주는 데 씀.
// '첫째·셋째 수' / '第1・第3水曜' 처럼 그 달의 몇 번째 요일만인 규칙도 읽음 (안 타는 쓰레기가 월 2회인 동네).

import { holidayOn } from "@/lib/holidays";

const WEEKDAYS: Record<string, number> = {
  일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6,
  日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6,
};

// "월~금"·"월요일~금요일"·"月〜金" 범위, "평일"·"주말"·"平日"·"土日" 묶음 → 각 요일로 펼침
const RANGE = /([일월화수목금토日月火水木金土])(?:요일|曜日?)?\s*[~〜～\-–]\s*([일월화수목금토日月火水木金土])(?:요일|曜日?)?/g;
function expandRanges(text: string): { text: string; days: number[] } {
  const days: number[] = [];
  let t = text.replace(RANGE, (_, a: string, b: string) => {
    const from = WEEKDAYS[a];
    const to = WEEKDAYS[b];
    for (let d = from, n = 0; n < 7; d = (d + 1) % 7, n++) {
      days.push(d);
      if (d === to) break;
    }
    return " ";
  });
  if (/평일|平日/.test(t)) days.push(1, 2, 3, 4, 5);
  if (/주말|土日/.test(t)) days.push(6, 0);
  t = t.replace(/평일|平日|주말|土日/g, " ");
  return { text: t, days };
}

export function weekdaysIn(input: string): number[] {
  const { text, days } = expandRanges(input);
  // 한글: 요일 글자 묶음이 다른 한글과 붙어 있지 않을 때만 ("월·목", "월목", "수요일" O / "수거"·"공휴일"·"매일" X)
  for (const m of text.matchAll(/(?<![가-힣])([일월화수목금토]+)(?=요일|[^가-힣]|$)/g)) {
    for (const c of m[1]) days.push(WEEKDAYS[c]);
  }
  // 일본어: 뒤에 曜 가 오거나 한자가 이어지지 않을 때 ("水曜日", "月・木" O / "金属"·"曜日"의 日·"毎日" X)
  for (const m of text.matchAll(/(?<![曜毎祝休定])([日月火水木金土])(?=曜|[^\u4e00-\u9fff]|$)/g)) days.push(WEEKDAYS[m[1]]);
  return [...new Set(days)].sort();
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export type GarbageRule = { kind: string; days: number[]; nth?: number[] };

// "<접두어> — 이름: 요일" 줄들. 쓰레기와 매주 할 일(빨래·장보기)이 같은 형식.
function parseRules(notes: string | null, prefix: string): GarbageRule[] {
  const re = new RegExp(`^\\s*(?:${prefix})\\s*[—\\-–:]?\\s*([^:：]+?)\\s*[:：]\\s*(.+)$`);
  const rules: GarbageRule[] = [];
  for (const line of notes?.split("\n") ?? []) {
    const m = re.exec(line);
    if (!m) continue;
    // "第1" 의 숫자·"첫째" 는 요일이 아님 — 몇 번째 주인지만 따로 읽음
    for (const { days, nth } of nthDays(m[2])) rules.push({ kind: m[1].trim(), days, ...(nth.length ? { nth } : {}) });
  }
  return rules;
}

export const parseGarbage = (notes: string | null) => parseRules(notes, "쓰레기|ゴミ|ごみ");
// 3) 여행 메모의 "매주 — 빨래: 수·일" — 한 달 살기의 요일 루틴. Today 에 그 요일이면 '오늘 할 일'.
export const parseRoutines = (notes: string | null) => parseRules(notes, "매주|毎週");

// 그 날(YYYY-MM-DD)에 해당하는 규칙 이름 (쓰레기 종류·할 일)
export function garbageOn(rules: GarbageRule[], date: string): string[] {
  const wd = weekdayOf(date);
  const week = Math.ceil(+date.slice(8, 10) / 7);
  return [...new Set(rules.filter((r) => r.days.includes(wd) && (!r.nth || r.nth.includes(week))).map((r) => r.kind))];
}

// 2) 장소 메모의 "휴무: 화" / "월요일 휴무" / "정기휴일: 월·화" / "定休日: 水" — 일본 식당·가게는 요일 휴무가 흔함.
// 키워드가 있는 줄에서 키워드·'공휴일' 을 지운 뒤 요일을 읽음 ('휴무일'·'공휴일' 의 '일' 이 일요일로 읽히지 않게).
// 그 날(YYYY-MM-DD)이 휴무 요일이면 true.
// 박물관·미술관의 "월요일 휴관" / "月曜休館" 도. "(祝日の場合は翌日)" / "(공휴일이면 다음 날)" 이 붙으면
// 일본 관례대로 공휴일엔 열고 그다음 평일에 쉼 (춘분 3/21·대체휴일 3/22 월 → 3/23 화 휴관).
const CLOSED_KEY = /휴무일?|휴관일?|휴업일?|정기\s*휴일|쉬는\s*날|定休日?|休館日?|休業日?/;
const isJpHoliday = (date: string) => holidayOn("Asia/Tokyo", date)?.kind === "holiday";
// 메모의 휴무 줄에서 쉬는 요일 (0=일)
// 휴무 줄에서 휴무를 말하는 부분만 — 괄호 속 단서("(祝日の場合は翌日)")와 다른 얘기 토막("월~금 영업, 토·일 휴무"의 앞)은 뺌.
// 예전엔 휴무 키워드가 든 토막만 읽어서 "휴무: 월, 화" 의 화요일을 놓쳤음.
// "월~토 11:00-21:00 일요일 휴무" 처럼 여는 요일이 한 토막에 같이 있으면 그 요일은 먼저 뗌 ("휴무: 월 11:00-21:00" 의 월은 남김)
const DAY_CHARS = "일월화수목금토日月火水木金土요曜평주말祝";
const OPEN_DAYS = new RegExp(
  `(?<!(?:${CLOSED_KEY.source})[\\s:：${DAY_CHARS}·・,、~〜～\\-–]*)(?<![가-힣一-龥])[${DAY_CHARS}][\\s${DAY_CHARS}·・~〜～\\-–]*[:：]?\\s*(?:(?:오전|오후|午前|午後)?\\s*\\d{1,2}(?:[:：]\\d{2}|[시時])?\\s*(?:[ap]m)?\\s*[~〜～\\-–][^\\s,、(（]*(?:\\s*\\d[\\d:：시時분分]*)?|영업(?!\\s*(?:안|x))|営業(?!し))`,
  "gi",
);
function closedPart(line: string): string {
  return line
    // "매월 둘째, 넷째 일요일"·"第1、3月曜日" — 순서를 이은 쉼표에서 자르면 앞 순서가 사라짐
    .replace(NTH_TOKEN, (m) => m.replace(/[,，、]/g, "·"))
    .replace(/((?:첫|둘|두|셋|세|넷|네)\s*(?:번\s*)?째(?:\s*주)?)\s*[,、]\s*(?=(?:둘|두|셋|세|넷|네|다섯)\s*(?:번\s*)?째)/g, "$1·")
    .replace(OPEN_DAYS, " , ")
    .replace(/[(（][^)）]*[)）]/g, (g) => (CLOSED_KEY.test(g) ? g : " "))
    .split(/[,，、/|]/)
    // 키워드 없는 토막은 요일만 나열한 것일 때만 ("휴무: 월, 화" 의 "화") — "수요일은 오후만" 같은 문장은 휴무로 안 읽음
    .filter((seg) => CLOSED_KEY.test(seg) || /^\s*(?:매주|毎週)?[\s일월화수목금토日月火水木金土요曜祝공휴·・~〜\-]*$/.test(seg.replace(NTH_TOKEN, " ")))
    .join(" ");
}
// 구글 지도 요일표를 옮겨 적으면 "월요일 휴무일" / "화요일 휴무일" 처럼 줄이 나뉨 — 휴무 줄을 모두 읽음
// 표에서 복사하면 요일과 시간이 다른 줄로 떨어짐 ("월요일" ↵ "휴무일") — 요일만 있는 줄은 다음 줄과 붙임
const joinWeekdayRows = (notes: string | null) =>
  (notes ?? "").replace(/^([ \t]*(?:[일월화수목금토]요일|[日月火水木金土]曜日))[ \t]*\n[ \t]*(?=\S)/gm, "$1 ");
// 元日 = 1/1, "1월 1일·2일" = "1월 1일·1월 2일" — '일'·'日' 이 일요일로 읽히지 않게 날짜로 풀어 둠
const spellDates = (l: string) => {
  let s = l.replace(/元[日旦]/g, "1/1 ");
  for (let i = 0; i < 5; i++) s = s.replace(/(?<!\d)(\d{1,2})(\s*[월月]\s*)(\d{1,2}[일日]?)(\s*[·・,，、]\s*)(\d{1,2}[일日])(?![曜요])/g, "$1$2$3$4$1$2$5");
  return s;
};
const closedLine = (notes: string | null) =>
  joinWeekdayRows(notes).split("\n").filter((l) => CLOSED_KEY.test(l) && !IRREGULAR.test(l)).map(spellDates).join(" , ");
// "휴무: 3/25" / "임시휴무 3/25~27" / "12/29-1/3 휴무" / "臨時休業 3月25日" — 날짜로 적은 휴무 (임시 휴업·연말연시).
// 점 표기("9.30")는 시각과 헷갈려 안 받음. 날짜 바로 뒤 요일("3/25 목", "3/25(목)")은 그날의 요일일 뿐 — 매주 목요일 휴무로 읽지 않게 같이 뗌.
const CLOSED_DATE = /(?<![\d.:/])(\d{1,2})(?:\/|\s*[月월]\s*)(\d{1,2})[日일]?(?:(?:\s*[(（][일월화수목금토日月火水木金土](?:요일|曜日?)?[)）])?\s*[~〜～\-–]\s*(?:(\d{1,2})(?:\/|\s*[月월]\s*))?(\d{1,2})[日일]?)?(?![\d.:/])(?:\s*[(（]?[일월화수목금토日月火水木金土][)）]?(?:요일|曜日?)?)?/g;
function closedDateRanges(line: string): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const m of line.matchAll(CLOSED_DATE)) {
    const m2 = m[3] ? +m[3] : +m[1];
    const d2 = m[4] ? +m[4] : +m[2];
    if (+m[1] < 1 || +m[1] > 12 || m2 < 1 || m2 > 12 || +m[2] < 1 || +m[2] > 31 || d2 < 1 || d2 > 31) continue;
    // "3/25~27" 처럼 끝이 날짜만이면 같은 달 뒤쪽 날이어야 함
    if (!m[3] && m[4] && d2 < +m[2]) continue;
    out.push({ from: +m[1] * 100 + +m[2], to: m2 * 100 + d2 });
  }
  return out;
}
export function closedDays(notes: string | null): number[] {
  const line = closedLine(notes);
  if (!line) return [];
  return weekdaysIn(closedText(line).replace(/[월月]\s*[1-5]\s*[회回]/g, " "));
}
const closedText = (line: string) =>
  closedPart(line.replace(CLOSED_DATE, " ").replace(/\d{1,2}\s*[일日월月](?![曜요])/g, " ")).replace(new RegExp(CLOSED_KEY, "g"), "");
// "월요일 휴무 (공휴일은 영업)" / "月曜定休（祝日の場合は営業）"
const OPEN_ON_HOLIDAY = /(?:祝日?|공휴일)[^,、/)）休휴]*(?:営業|開館|開園|영업|열어|오픈)/;

// "第2・第4火曜 定休" / "둘째·넷째 화요일 휴무" / "2·4째 주 화 휴무" — 그 달의 몇 번째 요일만 쉬는 가게. 없으면 매주.
const NTH: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 첫: 1, 둘: 2, 두: 2, 셋: 3, 세: 3, 넷: 4, 네: 4, 다섯: 5 };
const N = "[1-5１-５一二三四五]";
// "第1・第3" / "첫째"·"두 번째" / "2·4째"·"2번째" (뒤의 '주' 까지)
const NTH_TOKEN = new RegExp(`第\\s*${N}(?:\\s*[・·,、]\\s*第?\\s*${N}(?!\\d))*|(?:첫|둘|두|셋|세|넷|네|다섯)\\s*(?:번\\s*)?째(?:\\s*주)?|(?<!\\d)[1-5](?:\\s*[·・,]\\s*[1-5])*\\s*(?:번\\s*)?째(?:\\s*주)?`, "g");
const nthOf = (token: string) => [...token.matchAll(/다섯|[첫둘두셋세넷네1-5１-５一二三四五]/g)].map((m) => NTH[m[0]] ?? +m[0].normalize("NFKC"));
const uniq = (a: number[]) => [...new Set(a)].sort();
export const nthWeeks = (line: string): number[] => uniq([...line.matchAll(NTH_TOKEN)].flatMap((m) => nthOf(m[0])));

/** 요일마다 몇 번째 주인지 — "毎週月曜・第3火曜" 는 월=매주, 화=셋째 주. nth 가 비면 매주 */
function nthDays(input: string): { days: number[]; nth: number[] }[] {
  const line = input.replace(/[월月]\s*[1-5]\s*[회回]/g, " "); // "월 2회" 의 월
  const out = new Map<string, { days: number[]; nth: number[] }>();
  let nth: number[] = [];
  let fresh = false; // 순서만 나오고 아직 요일이 안 나옴 ("첫째·셋째 …")
  let last = 0;
  const take = (text: string) => {
    const days = weekdaysIn(text);
    if (days.length === 0) return;
    const key = uniq(nth).join();
    out.set(key, { days: uniq([...(out.get(key)?.days ?? []), ...days]), nth: uniq(nth) });
    fresh = false;
  };
  for (const m of line.matchAll(new RegExp(`${NTH_TOKEN.source}|매주|毎週`, "g"))) {
    take(line.slice(last, m.index));
    last = m.index + m[0].length;
    const n = nthOf(m[0]);
    nth = fresh ? [...nth, ...n] : n;
    fresh = n.length > 0;
  }
  take(line.slice(last));
  // "수요일 (첫째·셋째)" — 순서가 요일 뒤에 온 것
  const every = out.get("");
  if (fresh && every) every.nth = uniq(nth);
  return [...out.values()];
}

export function closedOn(notes: string | null, date: string): boolean {
  const line = closedLine(notes);
  if (!line) return false;
  const md = +date.slice(5, 7) * 100 + +date.slice(8, 10);
  // 해를 넘기는 구간(12/29-1/3)은 from > to
  if (closedDateRanges(line).some((r) => (r.from <= r.to ? md >= r.from && md <= r.to : md >= r.from || md <= r.to))) return true;
  const groups = nthDays(closedText(line));
  // 순서만 괄호 속에 따로 적은 것 — "화요일 휴무 (둘째·넷째)"
  const loose = groups.some((g) => g.nth.length > 0) ? [] : nthWeeks(line);
  const onDay = (d: string) =>
    groups.some(({ days, nth }) => {
      const weeks = nth.length > 0 ? nth : loose;
      return days.includes(weekdayOf(d)) && (weeks.length === 0 || weeks.includes(Math.ceil(+d.slice(8, 10) / 7)));
    });
  // "日・祝 定休" / "일·공휴일 휴무" — 공휴일에도 쉼 (일본 공휴일 기준; 다른 나라 여행은 요일만)
  if (!hasHolidayShift(line) && OPEN_ON_HOLIDAY.test(line) && isJpHoliday(date)) return false;
  if (!hasHolidayShift(line)) return onDay(date) || (/祝|공휴일/.test(closedPart(line)) && isJpHoliday(date));
  if (isJpHoliday(date)) return false;
  // 쉬는 요일이 공휴일이었으면 다음 날로 (연휴면 연휴 끝난 다음 날)
  let d = date;
  do {
    if (onDay(d)) return true;
    d = new Date(new Date(`${d}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  } while (isJpHoliday(d));
  return false;
}

// 메모의 '키: 값' 줄에서 값 — 키 패턴이 맞는 첫 줄 중 값이 있는 것. 줄 단위라 빈 '현관: ' 이 다음 줄을 잡지 않음.
export const DOOR_KEY = /(?:현관|도어락|비밀번호|키\s*박스)[^:：]*/;
export const WIFI_KEY = /(?:와이파이|wi-?fi)[^:：]*/i;
export const CHECKOUT_KEY = /체크아웃\s*(?:방법)?\s*/;
export function noteValue(notes: string | null, key: RegExp): string | undefined {
  const re = new RegExp(`(?:${key.source})[:：]\\s*(\\S.*)$`, key.flags);
  for (const line of notes?.split("\n") ?? []) {
    const m = re.exec(line);
    if (m) return m[1].trim();
  }
}

// 휴무 요일 칩 토글 — 휴무 줄을 "휴무: 월·화" 로 다시 씀 (공휴일 규칙 꼬리는 유지), 요일이 없어지면 줄 삭제.
// ponytail: "월~금 영업, 토·일 휴무" 같은 한 줄 혼합형은 휴무 요일만 남기고 다시 씀.
export function toggleClosedDay(notes: string, wd: number): string {
  const lines = notes.split("\n");
  // '부정기 휴무' 줄은 요일 줄이 아님 — 요일 칩이 그 줄을 덮어쓰지 않게
  const isDayLine = (l: string) => CLOSED_KEY.test(l) && !IRREGULAR.test(l);
  const i = lines.findIndex(isDayLine);
  // 휴무 줄이 여러 개("월요일 휴무일" / "화요일 휴무일")면 한 줄로 모음 — 안 그러면 둘째 줄 요일 칩이 안 꺼짐
  const cur = closedDays(notes);
  const days = cur.includes(wd) ? cur.filter((d) => d !== wd) : [...cur, wd].sort();
  const tail = hasHolidayShift(notes) ? " (공휴일이면 다음 날)" : "";
  // 날짜로 적은 휴무("3/25")는 요일 칩을 눌러도 남김
  const parts = [days.map((d) => "일월화수목금토"[d]).join("·"), ...[...closedLine(notes).matchAll(CLOSED_DATE)].map((m) => m[0].trim())].filter(Boolean);
  const line = parts.length ? `휴무: ${parts.join(", ")}${tail}` : null;
  if (i >= 0) {
    const rest = lines.filter((l, k) => k === i || !isDayLine(l));
    const at = rest.findIndex(isDayLine);
    if (line) rest[at] = line;
    else rest.splice(at, 1);
    return rest.join("\n");
  }
  return line ? (notes.trim() ? `${notes.replace(/\n+$/, "")}\n${line}` : line) : notes;
}

// 일본 미술관·박물관은 월요일 휴관이 흔함 (공휴일이면 다음 날). 메모에 휴무 요일을 안 적은 곳만 — 확인하라는 힌트.
const MUSEUM = /미술관|박물관|기념관|뮤지엄|museum|美術館|博物館|記念館|ミュージアム/i;
export function museumMaybeClosed(p: { name: string; alias?: string | null; notes: string | null }, date: string): boolean {
  if (closedDays(p.notes).length || /무휴|無休/.test(p.notes ?? "") || !MUSEUM.test(`${p.alias ?? ""} ${p.name}`)) return false;
  return closedOn("휴관: 월 (공휴일이면 다음 날)", date);
}

// 휴무 줄의 "(공휴일이면 다음 날)" 켜고 끄기 — 일본 미술관·박물관 관례
const SHIFT_TAIL = /\s*[(（][^)）]*(?:祝日|공휴일)[^)）]*[)）]/;
// 요일 휴무 줄 기준 ('부정기 휴무' 줄은 건너뜀 — 그 줄이 위에 있으면 칩이 엉뚱한 줄을 봤음)
const dayClosedLine = (l: string) => CLOSED_KEY.test(l) && !IRREGULAR.test(l);
export const hasHolidayShift = (notes: string) => {
  const line = notes.split("\n").find(dayClosedLine);
  return !!line && /祝日|공휴일/.test(line) && /翌|다음/.test(line);
};
export function toggleHolidayShift(notes: string): string {
  const lines = notes.split("\n");
  const i = lines.findIndex(dayClosedLine);
  if (i < 0) return notes;
  lines[i] = hasHolidayShift(lines[i]) ? lines[i].replace(SHIFT_TAIL, "") : `${lines[i]} (공휴일이면 다음 날)`;
  return lines.join("\n");
}

// 4) 장소 메모의 영업시간 — "영업: 11:00-21:00" / "営業時間 11:00〜21:00" / "영업 11시~21시".
// 점심·저녁 사이 쉬는 가게는 "11:00~15:00, 17:00~22:00" 처럼 여러 구간. 일본 가게는 20–21시에 닫는 곳이 많아,
// 일정 시각이 영업시간 밖이면 경고. 분 단위 [open, close] 구간들 (자정 넘기면 close+24h).
// 미술관·정원·절은 営業 대신 開館·開園·拝観 時間 이라고 씀
const HOURS_KEY = /영업|営業|오픈|open|운영|관람|開館|開園|拝観|ランチ|ディナー|런치|디너/i;
// 앞뒤로 숫자가 이어지면 시각이 아님 ("관람료 500-1000엔")
// 뒤에 단위가 붙으면 시각이 아님 ("관람 1~2시간", "런치 1~2만원", "오픈 10-20분 전")
const RANGE_RE = /(?<!\d)(\d{1,2})(?:[:：](\d{2})|[시時])?\s*[~〜～\-–]\s*(\d{1,2})(?!\d)(?:[:：](\d{2})(?![\d:：])|[시時](?![간間])|(?![시時:：]|\s?(?:시간|時間)|분(?!위)|分|[만천백]|원|엔|[万千円人名]|명|%))/g;
const LAST_RE = /(?:最終(?:入[館場園]|受付)|入[館場園]は|입장\s*마감|마지막\s*입장|라스트\s*오더|ラストオーダー|\bL\.?O\.?(?![a-z]))[^\d\n]{0,3}(\d{1,2})(?:[:：](\d{2})|[시時])/i;
// 구글 지도식 "오전 11:00~오후 9:00" / "11:00 AM – 9:00 PM" / "午後9時" → 24시간 표기
const pm = (ap: string, h: string) => {
  const p = /오후|午後|p/i.test(ap);
  return String(p && +h < 12 ? +h + 12 : !p && +h === 12 ? 0 : +h);
};
// "오후 5:30~10:00" / "5:30–10 PM" — 같은 반나절이면 한쪽에만 적음. 안 적힌 쪽은 순서가 맞는 반나절로
const HALF_RANGE =
  /(?<!\d)(오전|오후|午前|午後)?\s*(\d{1,2})((?:[:：]\d{2})?[시時]?)\s*([ap]\.?m\b\.?)?\s*[~〜～\-–]\s*(오전|오후|午前|午後)?\s*(\d{1,2})(?!\d)((?:[:：]\d{2})?[시時]?)\s*([ap]\.?m\b\.?)?/gi;
const halfRange = (all: string, k1: string | undefined, h1: string, m1: string, e1: string | undefined, k2: string | undefined, h2: string, m2: string, e2: string | undefined, at: number, line: string) => {
  const a = k1 ?? e1;
  const b = k2 ?? e2;
  if (!!a === !!b || +h1 > 12 || +h2 > 12) return all;
  const min = (h: string, mm: string) => +h * 60 + +(mm.match(/\d{2}/)?.[0] ?? 0);
  if (a) {
    // 앞에만 적음 — "오후 5:30~10:00"
    const from = pm(a, h1);
    const same = pm(a, h2);
    const to = min(same, m2) > min(from, m1) ? same : pm(/오후|午後|p/i.test(a) ? "am" : "pm", h2);
    return ` ${from}${m1}~${to}${m2} `;
  }
  const to = pm(b!, h2);
  // 뒤에만 적음 — "9:00~오후 10:00"·"9:00 - 10:00 PM" 은 아침 9시부터. "5:30–10 PM"·"5:30~오후 10:00" 처럼 이른 숫자면 저녁. 오후를 앞에 적은 말은 "디너"가 없으면 아침일 수 있음 ("5:00~오후 9:00" 시장)
  const late = `${+h1 + 12}`;
  const evening = +h1 <= (k2 && !/(?:디너|저녁|ディナー|夜)[^,，、/]*$/.test(line.slice(0, at)) ? 4 : 7) && (/오후|午後|p/i.test(b!) ? min(late, m1) < min(to, m2) : min(h1, m1) >= min(to, m2));
  const from = evening ? late : h1;
  return ` ${from}${m1}~${to}${m2} `;
};
export const to24h = (line: string) =>
  line
    .replace(/([~〜～\-–]\s*)(?:翌日?|다음\s*날|익일)\s*/g, "$1") // "17:00〜翌1:00" — 닫는 시각이 더 이르면 다음 날로 봄
    .replace(/(\d{1,2})\s*[시時]\s*(\d{2})\s*[분分]?/g, "$1:$2") // "11時30分" / "11시 30분" → 11:30
    .replace(HALF_RANGE, halfRange)
    .replace(/(오전|오후|午前|午後)\s*(\d{1,2})/g, (_, ap: string, h: string) => pm(ap, h))
    .replace(/(\d{1,2})((?:[:：]\d{2})?)\s*([ap])\.?m\b\.?/gi, (_, h: string, mm: string, ap: string) => pm(ap, h) + mm);
// 구글 지도 요일표 줄 — "수요일 오전 11:00~오후 9:00" / "水曜日 11:00～21:00" (영업 키워드 없이 요일로 시작)
const WD_HOURS = /^\s*(?:[일월화수목금토]요일|[日月火水木金土]曜日?)[\s:：]*(?:오전|오후|午前|午後)?\s*\d{1,2}[:：시時]/;
// "휴무: 月·祝" 이 아니라 시간이 같이 적힌 것만
// 시간만 적힌 줄 — 요일표를 복사하면 저녁 구간이 다음 줄로 떨어짐
const ONLY_HOURS = /^(?=.*\d[:：시時])(?=.*[~〜～\-–])(?:[\d:：시時분分\s~〜～\-–,、.]|오전|오후|午前|午後|[ap]\.?m)+$/i;
// "09:30-21:30 · 치즈케이크 965엔" — '영업' 없이 시간부터 적은 줄. 약속·예약 시각일 수도 있어서
// 다른 영업 줄이 없고, 네 시간 넘게 열거나 한 시간 반 넘는 두 구간(점심·저녁)일 때만 영업시간으로 봄
const BARE_HOURS = /^\s*(?:[-•·*]\s*)?(\d{1,2})[:：](\d{2})\s*[~〜～\-–]\s*(\d{1,2})[:：](\d{2})/;
const CLOCK_RANGE = /(\d{1,2})[:：](\d{2})\s*[~〜～\-–]\s*(\d{1,2})[:：](\d{2})/g;
const NOT_HOURS = /예약|약속|만나|미팅|투어|할인|세일|행사|공연|체크인|체크아웃|입실|수업|대여|퍼레이드|불꽃|점등|라이트업|야경|줄\s*서|버스|기차|전철|셔틀|짐|회차|비\s|비$|예보|予約|集合|出発|도착|출발/;
function bareHours(lines: string[]): string[] {
  // "네기야키. 17:00-24:00 줄 40분" — 마침표·가운뎃점 뒤부터 적은 것도
  const bare = lines.filter((l) => !NOT_HOURS.test(l)).flatMap((l) => l.split(/[.·|]\s+|\s\/\s/)).filter((l) => BARE_HOURS.test(l));
  const spans = bare.flatMap((l) =>
    [...l.matchAll(CLOCK_RANGE)].map((m) => {
      const [, h1, m1, h2, m2] = m.map(Number);
      const span = h2 * 60 + m2 - (h1 * 60 + m1);
      return span > 0 ? span : span + 24 * 60;
    }),
  );
  return spans.some((s) => s >= 4 * 60) || (spans.length > 1 && spans.every((s) => s >= 90)) ? bare : [];
}
const joinHourRows = (lines: string[]) =>
  lines.reduce<string[]>((out, l) => {
    const prev = out.at(-1);
    if (prev && ONLY_HOURS.test(l) && /\d/.test(prev) && (HOURS_KEY.test(prev) || WD_HOURS.test(prev))) out[out.length - 1] = `${prev}, ${l.trim()}`;
    else out.push(l);
    return out;
  }, []);
const MEAL = /ランチ|ディナー|런치|디너|점심|저녁/;
const HOLIDAY_HOURS = /(?:祝|공휴일)[^休휴]*\d/;
/** date(YYYY-MM-DD)를 주면 요일이 적힌 토막("토·일 10-22", "수요일 11:00~21:00")은 그 요일 것만 */
export function openHours(notes: string | null, date?: string): { open: number; close: number }[] {
  // 구글 지도에서 옮겨 적으면 "ランチ 11:30-14:00" / "ディナー 17:30-22:00" 처럼 줄이 나뉨 — 영업 줄을 모두 읽음
  // (예전엔 첫 줄만 읽어 저녁 일정을 영업시간 밖으로 봤음)
  const all = joinHourRows(joinWeekdayRows(notes).split("\n"));
  const named = all.filter((l) => HOURS_KEY.test(l) || WD_HOURS.test(l));
  const lines = named.length > 0 ? named : bareHours(all);
  if (lines.length === 0) return [];
  // "(L.O.21:30)" 같은 라스트 오더 괄호는 구간이 아님
  const rows = lines.map((l) => to24h(l.replace(/[(（][^)）]*[)）]/g, "")).split(/[,，、/]/));
  const segs = rows.flat();
  const wd = date ? weekdayOf(date) : null;
  // "平日 11-21, 土日祝 10-22" — 월요일이어도 공휴일이면 祝 쪽 시간. 祝 를 안 적은 가게는 요일대로
  const holiday = !!date && segs.some((s) => HOLIDAY_HOURS.test(s)) && isJpHoliday(date);
  const out: { open: number; close: number }[] = [];
  // "화~일 11:30-14:30, 17:30-22:00" — 요일은 첫 구간에만 적음. 뒤 구간은 앞 구간의 요일을 이어받음
  let carry: number[] = [];
  let carryHoliday = false;
  // "월, 화, 수 11-21" — 시간 앞에 쉼표로 늘어놓은 요일
  let listed: number[] = [];
  let mealFirst = false; // "ランチ 平日 11-14、ディナー 17-22" — 요일이 그 끼니에만 걸림
  let seen: number[] = []; // "금·토 11-23, 나머지 11-21"
  for (const [seg, first] of rows.flatMap((row) => row.map((x, i) => [x, i === 0] as const))) {
    if (first) [carry, carryHoliday, listed, mealFirst, seen] = [[], false, [], false, []];
    const timed = new RegExp(RANGE_RE.source).test(seg);
    if (holiday) {
      if (HOLIDAY_HOURS.test(seg)) carryHoliday = true;
      else if (weekdaysIn(seg).length > 0 || /평일|平日|매일|毎日/.test(seg)) carryHoliday = false;
      if (!carryHoliday) continue;
    } else if (wd != null) {
      // "平日 11-21, 土日祝 10-22" / "평일·주말" — 平日의 日 을 일요일로 읽지 않게 먼저 떼어 냄
      const own = [
        ...(/平日|평일/.test(seg) ? [1, 2, 3, 4, 5] : []),
        ...(/週末|주말/.test(seg) ? [0, 6] : []),
        // "휴무: 일 · 영업: 9:00-18:00" 처럼 한 줄에 같이 적으면 휴무 요일(일)을 영업 요일로 읽어
        // 다른 요일마다 "영업시간이 없어" 경고가 떴음 — 휴무 토막의 요일은 빼고 봄
        ...weekdaysIn(
          seg
            .replace(new RegExp(`(?:${CLOSED_KEY.source})\\s*[:：]?[\\s일월화수목금토日月火水木金土요曜祝공휴·・~〜-]*`, "g"), " ")
            .replace(/平日|평일|週末|주말|営業日|本日|毎日|매일/g, " "),
        ),
      ];
      if (!timed) {
        if (CLOSED_KEY.test(seg)) listed = [];
        else listed.push(...own);
        continue;
      }
      if (own.length > 0) {
        carry = [...own, ...listed];
        seen.push(...carry);
        mealFirst = new RegExp(`^(?:\\s|${HOURS_KEY.source}|시간|時間|[:：])*(?:${MEAL.source})`, "i").test(seg) || (mealFirst && !MEAL.test(seg));
      } else if (/매일|毎日/.test(seg) || (mealFirst && MEAL.test(seg))) carry = [];
      // "런치 11-14, 주말 11-15, 디너 17-22" — 요일은 런치에만 걸린 말
      else if (carry.length === 0 && MEAL.test(seg)) mealFirst = true;
      else if (/나머지|그\s?외|その他|それ以外|他の日/.test(seg)) carry = [0, 1, 2, 3, 4, 5, 6].filter((d) => !seen.includes(d));
      listed = [];
      if (carry.length > 0 && !carry.includes(wd)) continue;
    }
    for (const m of seg.matchAll(RANGE_RE)) {
      const open = +m[1] * 60 + +(m[2] ?? 0);
      let close = +m[3] * 60 + +(m[4] ?? 0);
      if (open >= 24 * 60 || close > 30 * 60) continue;
      if (close <= open) close += 24 * 60;
      out.push({ open, close });
    }
  }
  // 마지막 입장·라스트 오더가 적혀 있으면 그 시각을 닫는 시각으로 — 그 뒤엔 가도 못 들어감
  const m = notes?.match(LAST_RE);
  if (m) {
    const last = +m[1] * 60 + +(m[2] ?? 0);
    for (const r of out) for (const x of [last, last + 24 * 60]) if (x > r.open && x < r.close) r.close = x;
  }
  return out;
}

/** 영업시간은 적혀 있는데 그 요일 것이 없음 ("화~일 11-21" 의 월요일) — 쉬는 날일 가능성 */
export const noHoursThatDay = (notes: string | null, date: string) => openHours(notes).length > 0 && openHours(notes, date).length === 0;

const hhmmMin = (hhmm: string) => {
  const [hh, mm] = hhmm.split(":").map(Number);
  return hh * 60 + mm;
};
// t 가 들어 있는 구간 (새벽 1시는 전날 밤 영업 구간에도 맞춰 봄)
function rangeAt(ranges: { open: number; close: number }[], t: number) {
  for (const r of ranges) for (const x of [t, t + 24 * 60]) if (x >= r.open && x < r.close) return { r, x };
  return null;
}

/** 일정 시각(HH:MM)이 영업시간 밖이면 "영업 11:00–15:00 · 17:00–22:00" 문구 */
export function outsideHours(notes: string | null, startTime: string | null, date?: string): string | null {
  const ranges = openHours(notes, date);
  if (ranges.length === 0 || !startTime || rangeAt(ranges, hhmmMin(startTime))) return null;
  const f = (x: number) => `${String(Math.floor(x / 60) % 24).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
  return `영업 ${ranges.map((r) => `${f(r.open)}–${f(r.close)}`).join(" · ")}`;
}

/** 영업 중이면 그 구간이 닫기까지 남은 분 (영업시간 메모가 없거나 영업 밖이면 null) */
export function minutesToClose(notes: string | null, hhmm: string, date?: string): number | null {
  const hit = rangeAt(openHours(notes, date), hhmmMin(hhmm));
  return hit ? hit.r.close - hit.x : null;
}

/** 머무는 시간(분)을 다 채우기 전에 닫으면 — 시작 시각에서 닫기까지 남은 분 */
export function closesBeforeEnd(notes: string | null, startTime: string | null, durationMin: number | null, date?: string): number | null {
  const left = startTime && durationMin ? minutesToClose(notes, startTime, date) : null;
  return left != null && left < durationMin! ? left : null;
}

/**
 * 영업시간에 맞는 가장 가까운 시작 시각 — 열기 전·쉬는 시간이면 여는 시각, 머무는 동안 닫으면 그만큼 당김.
 * 이미 맞거나(또는 메모가 없거나) 어떻게 해도 안 맞으면 null
 */
export function fitHours(notes: string | null, startTime: string | null, durationMin: number | null, date?: string): string | null {
  if (!startTime) return null;
  const ranges = openHours(notes, date);
  const x = hhmmMin(startTime);
  if (ranges.length === 0 || (!outsideHours(notes, startTime, date) && closesBeforeEnd(notes, startTime, durationMin, date) == null)) return null;
  const stay = durationMin ?? 60;
  // 각 구간에서 다 머물 수 있는 시작 시각 중 지금 것과 가장 가까운 것
  const best = ranges
    .filter((r) => r.close - r.open >= stay && r.open < 24 * 60)
    .map((r) => {
      // 새벽 1시 반은 전날 밤 영업(18–26시)의 25:30
      const at = x < 6 * 60 && r.close > 24 * 60 ? x + 24 * 60 : x;
      const t = Math.min(Math.max(at, r.open), r.close - stay);
      return { t, gap: Math.abs(t - at), ok: t < 24 * 60 || at >= 24 * 60 };
    })
    .filter((c) => c.ok)
    .sort((a, b) => a.gap - b.gap)[0];
  if (!best || best.gap === 0) return null;
  const t = best.t % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// 5) "예약 필요" 메모 — 인기 식당·전망대·팀랩은 며칠 전에 차서, 일정이 가까워지면 Today 가 물어봄.
// "예약 완료"·"予約済" 줄이 있으면 끝난 것.
const NEEDS_RESERVATION = /예약\s*(?:필요|필수|해야)(?!\s*(?:없|하지\s*않|안))|要予約|予約(?:必須|制|が必要)/;
const RESERVED = /예약\s*(?:완료|했|함|됨)|予約済/;
export const needsReservation = (notes: string | null) => !!notes && NEEDS_RESERVATION.test(notes) && !RESERVED.test(notes);
export const markedReservation = (notes: string) => NEEDS_RESERVATION.test(notes);
/** '예약 필요' 칩 — 줄 추가 / 그 줄(과 '예약 완료' 줄) 지우기 */
export function toggleReservation(notes: string): string {
  if (!markedReservation(notes)) return notes.trim() ? `${notes.replace(/\n+$/, "")}\n예약 필요` : "예약 필요";
  return notes
    .split("\n")
    .filter((l) => !NEEDS_RESERVATION.test(l) && !RESERVED.test(l) && !/^\s*예약\s*오픈\s*[:：]?\s*$/.test(l))
    .join("\n");
}

// 6) "현금만" 메모 — 일본 라멘집·작은 식당은 현금만 받는 곳이 아직 많음
// 6-2) "예약 오픈: 2/10" / "예약 시작 2월 10일" / "予約開始 2/10" — 지브리(전달 10일)·팀랩·전망대처럼 판매 시작일이 정해진 곳.
// 연도는 안 적으니 방문일(없으면 여행 시작일) 이전의 가장 가까운 그 날짜로. YYYY-MM-DD 또는 null.
// "예약 오픈: 전달 10일" 은 가는 달의 전달 — 날짜를 3월에서 4월로 옮기면 오픈일도 3/10 으로 따라감.
export function reservationOpens(notes: string | null, before: string): string | null {
  const rel = notes?.match(/(?:예약|예매|판매|티켓)\s*(?:오픈|시작|개시)[^\d\n]{0,4}(?:전달|전\s*달|지난달)\s*(\d{1,2})\s*일|前月\s*(\d{1,2})\s*日/);
  if (rel) {
    const [y, mo] = [+before.slice(0, 4), +before.slice(5, 7)];
    const d = Math.min(+(rel[1] ?? rel[2]), new Date(Date.UTC(y, mo - 1, 0)).getUTCDate());
    return d >= 1 ? new Date(Date.UTC(y, mo - 2, d)).toISOString().slice(0, 10) : null;
  }
  const m = notes?.match(/(?:예약|예매|판매|티켓)\s*(?:오픈|시작|개시)[^\d\n]{0,6}(\d{1,2})\s*[/.월]\s*(\d{1,2})|(?:予約|販売|発売)(?:開始|受付)[^\d\n]{0,6}(\d{1,2})\s*[/.月]\s*(\d{1,2})/);
  if (!m) return null;
  const mm = +(m[1] ?? m[3]);
  const dd = +(m[2] ?? m[4]);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const md = `${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  const y = +before.slice(0, 4);
  return `${md <= before.slice(5, 10) ? y : y - 1}-${md}`;
}

// 7) 不定休 — 쉬는 날이 정해져 있지 않은 가게 (개인 식당·카페에 흔함). 요일로 못 잡으니 가기 전 확인만.
const IRREGULAR = /[부비]정기\s*휴[무일]|不定休/;
export const irregularClosed = (notes: string | null) => !!notes && IRREGULAR.test(notes);
export function toggleIrregularClosed(notes: string): string {
  if (!irregularClosed(notes)) return notes.trim() ? `${notes.replace(/\n+$/, "")}\n부정기 휴무` : "부정기 휴무";
  return notes.split("\n").filter((l) => !IRREGULAR.test(l)).join("\n");
}

const CASH_ONLY = /현금\s*(?:결제|으로)?\s*만|카드\s*(?:안\s*됨|불가|X)|現金(?:払い|決済|支払い?)?のみ|カード不可|キャッシュのみ|cash[\s-]*only/i;
export const cashOnly = (notes: string | null) => !!notes && CASH_ONLY.test(notes);
export function toggleCashOnly(notes: string): string {
  if (!cashOnly(notes)) return notes.trim() ? `${notes.replace(/\n+$/, "")}\n현금만` : "현금만";
  return notes.split("\n").filter((l) => !CASH_ONLY.test(l)).join("\n");
}
