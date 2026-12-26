// 연말연시에 쉬는 명소 — 각 시설 발표나 정해진 휴관일로 확인한 것만. 해마다 달라서 확인한 해(2026–27)에만 씀.
// 카드와 함께 늘 실리는 파일이라 city-spots(명소 전체)를 끌어오지 않고 좌표를 따로 적음 — 같은지는 테스트가 봄.
import { haversineKm } from "@/lib/geo";
import { closedOn } from "@/lib/weekday-notes";

export type YearEndClosure = {
  /** city-spots 의 일본어 이름 */
  ja: string;
  /** 이 도시에 묵으면 카드에 보여 줌 */
  cities: string[];
  name: string;
  lat: number;
  lng: number;
  /** 쉬는 첫날·마지막 날 */
  from: string;
  to: string;
  /** 여기만 쉬고 나머지는 열어 둠 — '휴무' 로 치지 않음 */
  part?: string;
  /** 앞뒤로 더 알아 둘 것 */
  more?: string;
  /** 이름으로만 알아봄 — 미술관이 붙어 있거나(나카노시마) 넓어서 좌표로는 옆 가게와 헷갈리는 곳 */
  match?: RegExp;
  /** match 를 볼 반경(km) — 기본 2. 체인점은 도시 전체 */
  within?: number;
};

const KANSAI = ["오사카", "교토", "고베", "나라"];
const iso = (md: string) => (md < "02" ? `2027-${md}` : `2026-${md}`);
const c = (cities: string[], name: string, ja: string, lat: number, lng: number, from: string, to: string, extra: Pick<YearEndClosure, "part" | "more" | "match" | "within"> = {}): YearEndClosure => ({ cities, name, ja, lat, lng, from: iso(from), to: iso(to), ...extra });

export const YEAR_END: YearEndClosure[] = [
  c(["오사카", "고베", "나라"], "오사카성", "大阪城", 34.6873, 135.5262, "12-28", "01-01", { part: "천수각", more: "공원은 열려 있어" }),
  c(["오사카"], "오사카 역사박물관", "大阪歴史博物館", 34.6827, 135.5208, "12-28", "01-04"),
  c(["오사카"], "덴노지 동물원", "天王寺動物園", 34.651, 135.508, "12-28", "12-31", { match: /[덴텐]노지 ?동물원|天王寺動物園|tennoji zoo/i }),
  c(["오사카"], "반파쿠 기념공원", "万博記念公園", 34.8094, 135.5324, "12-31", "01-01", { more: "12/28–30은 문 열어", match: /(?:반파쿠|만박) ?기념 ?공원|태양의 ?탑|万博記念公園|太陽の塔|expo ?'?70/i }),
  c(["오사카"], "국립국제미술관", "国立国際美術館", 34.6917, 135.4919, "12-28", "01-04", { match: /국립 ?국제 ?미술관|国立国際美術館|national museum of art,? osaka/i }),
  c(["오사카"], "오사카 시립과학관", "大阪市立科学館", 34.6914, 135.4914, "12-28", "01-04", { match: /오사카 ?(?:시립 ?)?과학관|大阪市立科学館|osaka science museum/i }),
  c(["오사카"], "컵누들 뮤지엄 이케다", "カップヌードルミュージアム 大阪池田", 34.8183, 135.4267, "12-28", "01-02", { more: "1/12–15도 쉬어", match: /컵 ?(?:누들|라면) ?(?:뮤지엄|박물관)|カップヌードル|cup ?noodles? museum/i }),
  c(["오사카"], "오사카 주거박물관", "大阪くらしの今昔館", 34.7107, 135.5115, "09-01", "01-05", { more: "공사 중 — 1/6에 다시 열어", match: /주거 ?박물관|주택 ?박물관|今昔館|museum of housing/i }),
  c(["나라", "오사카"], "나라 국립박물관", "奈良国立博物館", 34.6833, 135.838, "12-28", "01-01", { more: "불상관은 공사로 계속 쉬어", match: /나라 ?국립 ?박물관|奈良国立博物館|nara national museum/i }),
  c(["교토"], "교토 국제만화박물관", "京都国際マンガミュージアム", 35.0117, 135.7592, "12-26", "01-06", { match: /만화 ?(?:박물관|뮤지엄)|망가 ?뮤지엄|マンガミュージアム|manga museum/i }),
  c(["교토", "오사카"], "니조성", "二条城", 35.0142, 135.7482, "12-29", "12-31", { more: "니노마루 궁전 안은 12/26–1/3 내내 못 봐" }),
  c(["교토"], "교토 국립박물관", "京都国立博物館", 34.99, 135.7731, "12-28", "01-01"),
  c(["교토"], "교토 철도박물관", "京都鉄道博物館", 34.9871, 135.7424, "12-30", "01-01"),
  c(KANSAI, "히메지성", "姫路城", 34.8394, 134.6939, "12-29", "12-30"),
  c(KANSAI, "고코엔", "好古園", 34.8384, 134.69, "12-29", "12-30"),
  // 가게마다 달라 통째로 휴무로는 안 침
  c(["오사카"], "구로몬 시장", "黒門市場", 34.6654, 135.5062, "01-01", "01-03", { part: "일부 가게", more: "가게마다 달라 — 해산물 나카가와는 1/4 9시에 다시 열어", match: /(?:구로|쿠로)몬 ?(?:이치바 ?)?시장|黒門市場|kuromon/i }),
  c(["오사카", "고베"], "아리마 금탕", "有馬温泉 金の湯", 34.7968, 135.2474, "01-01", "01-01", { match: /금탕|킨노유|金の湯/ }),
  c(["오사카", "고베"], "아리마 은탕", "有馬温泉 銀の湯", 34.7953, 135.248, "01-01", "01-01", { match: /은탕|긴노유|銀の湯/ }),
  c([], "와카야마성", "和歌山城", 34.2277, 135.1715, "12-29", "12-31"),
  c([], "사카이 전통산업회관", "堺伝匠館", 34.5829, 135.4748, "12-29", "01-03"),
  c(["도쿄"], "신주쿠 교엔", "新宿御苑", 35.6852, 139.7101, "12-29", "01-03"),
  c(["도쿄"], "하마리큐 정원", "浜離宮恩賜庭園", 35.6597, 139.7634, "12-29", "01-01"),
  c(["도쿄"], "리쿠기엔", "六義園", 35.7331, 139.7464, "12-29", "01-01"),
  c(["도쿄"], "기요스미 정원", "清澄庭園", 35.6805, 139.7975, "12-29", "01-01"),
  c(["도쿄"], "도쿄 국립박물관", "東京国立博物館", 35.7188, 139.7765, "12-26", "12-31", { more: "1/4도 쉬어" }),
  c(["도쿄"], "국립서양미술관", "国立西洋美術館", 35.7154, 139.7758, "12-28", "01-01", { more: "1/4도 쉬어" }),
  c(["도쿄"], "지브리 미술관", "三鷹の森ジブリ美術館", 35.6962, 139.5704, "12-27", "01-02"),
  c(["나고야"], "리니어·철도관", "リニア・鉄道館", 35.0487, 136.8506, "12-28", "01-01"),
];

// '굿라이프 카페'·'Life Coffee' 는 아님 — 이름 맨 앞이 라이프이고 지점·슈퍼라고 적힌 것만
const LIFE = /^라이프(?:$| (?!스타일|카페|커피|스토리)(?:.*\S점(?=$|[\s(])|.*(?:슈퍼|마트)|센트럴))|^life (?!style|coffee|cafe|drug|book|goods)(?:\S+ ?店|\S+ store$|supermarket|central square)|^(?:ライフ)?セントラルスクエア.*店|^ライフ(?!スタイル|デザイン|サポート|ブック|カフェ)\S*店/i;

// 오사카 백화점·쇼핑몰 — 각 점포 안내로 확인 (2026.12). 안에 든 식당도 같이 쉬어서 이름에 백화점이 들어가면 알려 줌
const STORES: YearEndClosure[] = [
  c([], "한큐 우메다 본점", "阪急うめだ本店", 34.7028, 135.4985, "01-01", "01-02", { within: 0.5, more: "1/3 10시부터", match: /한큐 ?(?:오사카 ?)?(?:백화점|본점|우메다)|우메다 ?한큐|阪急 ?(?:うめだ|梅田|百貨店)|hankyu (?:department|umeda|main)/i }),
  c([], "한신 우메다 본점", "阪神梅田本店", 34.7012, 135.4975, "01-01", "01-02", { within: 0.5, more: "1/3 9시 30분부터", match: /한신 ?(?:오사카 ?)?(?:백화점|본점|우메다)|우메다 ?한신|阪神 ?(?:梅田|百貨店)|hanshin (?:department|umeda|main)/i }),
  c([], "다이마루 우메다점", "大丸梅田店", 34.7017, 135.496, "01-01", "01-02", { within: 0.5, match: /다이마루|大丸|daimaru/i }),
  c([], "다카시마야 오사카점", "大阪高島屋", 34.6645, 135.5015, "01-01", "01-02", { within: 0.5, match: /[다타]카시마야|高島屋|タカシマヤ|takashimaya/i }),
  c([], "다이마루 신사이바시점", "大丸心斎橋店", 34.6735, 135.5011, "01-01", "01-01", { within: 0.5, more: "1/2 9시 30분부터", match: /다이마루|大丸|daimaru/i }),
  c([], "긴테쓰 하루카스 본점", "あべのハルカス近鉄本店", 34.6459, 135.5138, "01-01", "01-01", { within: 0.5, match: /[긴킨]테[쓰츠] ?(?:백화점|본점|하루카스)|하루카스 ?(?:[긴킨]테[쓰츠]|백화점)|近鉄 ?(?:百貨店|本店)|kintetsu (?:department|main)/i }),
  c([], "난바 시티", "なんばCITY", 34.6634, 135.5021, "12-31", "01-01", { within: 0.5, more: "1/2 10시부터", match: /난바 ?시티|なんば ?city|namba city/i }),
  c([], "루쿠아 오사카", "ルクア大阪", 34.7034, 135.4958, "01-01", "01-01", { within: 0.5, match: /루쿠아|ルクア|lucua/i }),
];
// 백화점 이름이 붙은 다른 것 — 호텔·정류장·딴 건물, 그리고 역 ('오사카역 다이마루 백화점' 은 백화점)
const NOT_STORE = /호텔|hotel|ホテル|정류장|버스|주차|빌딩|ビル|building|[3삼] ?번가|三番街|横丁|지하상가|[앞옆](?=$|\s)|근처/i;
const STATION = /역(?=$|[\s(에])|駅|station|\bsta\./i;
const notStore = (n: string) => NOT_STORE.test(n) || (STATION.test(n) && !/백화점|본점|百貨店|本店/.test(n));

// 장보기 체인 — 지점들이 같은 날 쉼. 오사카 시내 지점 안내로 확인 (2026.12)
const CHAINS: YearEndClosure[] = [
  c([], "라이프", "ライフ", 34.67, 135.51, "01-01", "01-03", { within: 15, more: "12/31은 20시까지, 1/4는 10시부터", match: LIFE }),
  c([], "간사이 슈퍼", "関西スーパー", 34.67, 135.51, "01-01", "01-01", { within: 25, match: /[간칸]사이 ?슈퍼|関西スーパー|kansai super/i }),
];

const inside = (x: YearEndClosure, iso: string) => iso >= x.from && iso <= x.to;
const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

/** "12/28–1/1" */
export const closureRange = (x: YearEndClosure): string => (x.from === x.to ? md(x.from) : `${md(x.from)}–${md(x.to)}`);

/** 그 도시에서 여행 날짜와 겹치는 것 */
export const yearEndIn = (city: string | null, isos: string[]): YearEndClosure[] =>
  YEAR_END.filter((x) => city != null && x.cities.includes(city) && isos.some((d) => inside(x, d)));

/** 담아 둔 장소가 그날 쉬는 명소인지 — 이름이 같거나 바로 그 자리(120m) */
export const yearEndOf = (p: { name: string; alias?: string | null; lat: number | null; lng: number | null }, iso: string, near = 0.12): YearEndClosure | null =>
  [...YEAR_END, ...STORES, ...CHAINS].find((x) => {
    if (!inside(x, iso)) return false;
    if (!x.within && (p.name === x.name || p.name === x.ja)) return true;
    const km = haversineKm(x, p);
    // 이름이 같아도 다른 도시(컵누들 뮤지엄 요코하마)면 아님. 위치를 모르면 이름만으로는 말하지 않음
    return x.match ? km != null && km < (x.within ?? 2) && [p.name, p.alias].some((n) => !!n && x.match!.test(n) && !(STORES.includes(x) && notStore(n))) : (km ?? 9) < near;
  }) ?? null;

// 일부만 쉬는 곳(오사카성)의 그 부분을 부르는 말
const PART = /천수각|天守閣|main tower|castle tower|castle keep|tenshu/i;
/** 휴무로 단정할 때는 더 좁게 — 서양미술관 옆 문화회관, 역사박물관 옆 방송국은 다른 곳 */
const SAME_SPOT = 0.05;

/** 그날 문을 닫는 곳 — 메모에 적은 휴무, 또는 발표된 연말연시 휴관. 일부만 쉬는 곳(오사카성 천수각)은 그 이름일 때만 */
export function shutOn(p: { name: string; alias?: string | null; lat: number | null; lng: number | null; notes: string | null }, iso: string): boolean {
  if (closedOn(p.notes, iso)) return true;
  const x = yearEndOf(p, iso, SAME_SPOT);
  return !!x && (!x.part || PART.test(`${p.name} ${p.alias ?? ""}`));
}

export const shutOnDay = (p: Parameters<typeof shutOn>[0] | undefined, iso: string) => !!p && shutOn(p, iso);

/** 휴무 경고 한 줄 — 메모에 안 적은 연말연시 휴관이면 언제까지 쉬는지도 */
export function shutLabel(p: Parameters<typeof shutOn>[0], iso: string): string {
  const x = closedOn(p.notes, iso) ? null : yearEndOf(p, iso, SAME_SPOT);
  return x ? `${/^(?:12|01)/.test(x.from.slice(5, 7)) ? "연말연시 " : ""}${x.within ? "휴무" : "휴관"} ${closureRange(x)}` : "이 날은 휴무";
}

/** 점검·공사로 길게 쉬는 명소 — 발표된 날짜만 */
export const LONG_SHUT: { ja: string; from: string; to: string }[] = [
  { ja: "神戸布引ハーブ園 ロープウェイ", from: "2027-01-23", to: "2027-02-12" },
  { ja: "森美術館", from: "2027-09-24", to: "2028-04-20" },
];

/** 그날 이 명소가 통째로 쉬는지 */
export const shutYearEnd = (ja: string, iso: string): boolean =>
  YEAR_END.some((x) => x.ja === ja && !x.part && inside(x, iso)) || LONG_SHUT.some((x) => x.ja === ja && iso >= x.from && iso <= x.to);
