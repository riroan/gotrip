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
};

const KANSAI = ["오사카", "교토", "고베", "나라"];
const c = (cities: string[], name: string, ja: string, lat: number, lng: number, from: string, to: string, extra: Pick<YearEndClosure, "part" | "more"> = {}): YearEndClosure => ({ cities, name, ja, lat, lng, from: `2026-${from}`, to: to < "02" ? `2027-${to}` : `2026-${to}`, ...extra });

export const YEAR_END: YearEndClosure[] = [
  c(["오사카", "고베", "나라"], "오사카성", "大阪城", 34.6873, 135.5262, "12-28", "01-01", { part: "천수각", more: "공원은 열려 있어" }),
  c(["오사카"], "오사카 역사박물관", "大阪歴史博物館", 34.6827, 135.5208, "12-28", "01-04"),
  c(["교토", "오사카"], "니조성", "二条城", 35.0142, 135.7482, "12-29", "12-31", { more: "니노마루 궁전 안은 12/26–1/3 내내 못 봐" }),
  c(["교토"], "교토 국립박물관", "京都国立博物館", 34.99, 135.7731, "12-28", "01-01"),
  c(["교토"], "교토 철도박물관", "京都鉄道博物館", 34.9871, 135.7424, "12-30", "01-01"),
  c(KANSAI, "히메지성", "姫路城", 34.8394, 134.6939, "12-29", "12-30"),
  c(["도쿄"], "신주쿠 교엔", "新宿御苑", 35.6852, 139.7101, "12-29", "01-03"),
  c(["도쿄"], "하마리큐 정원", "浜離宮恩賜庭園", 35.6597, 139.7634, "12-29", "01-01"),
  c(["도쿄"], "리쿠기엔", "六義園", 35.7331, 139.7464, "12-29", "01-01"),
  c(["도쿄"], "기요스미 정원", "清澄庭園", 35.6805, 139.7975, "12-29", "01-01"),
  c(["도쿄"], "도쿄 국립박물관", "東京国立博物館", 35.7188, 139.7765, "12-26", "12-31", { more: "1/4도 쉬어" }),
  c(["도쿄"], "국립서양미술관", "国立西洋美術館", 35.7154, 139.7758, "12-28", "01-01", { more: "1/4도 쉬어" }),
  c(["도쿄"], "지브리 미술관", "三鷹の森ジブリ美術館", 35.6962, 139.5704, "12-27", "01-02"),
  c(["나고야"], "리니어·철도관", "リニア・鉄道館", 35.0487, 136.8506, "12-28", "01-01"),
];

const inside = (x: YearEndClosure, iso: string) => iso >= x.from && iso <= x.to;
const md = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

/** "12/28–1/1" */
export const closureRange = (x: YearEndClosure): string => `${md(x.from)}–${md(x.to)}`;

/** 그 도시에서 여행 날짜와 겹치는 것 */
export const yearEndIn = (city: string | null, isos: string[]): YearEndClosure[] =>
  YEAR_END.filter((x) => city != null && x.cities.includes(city) && isos.some((d) => inside(x, d)));

/** 담아 둔 장소가 그날 쉬는 명소인지 — 이름이 같거나 바로 그 자리(120m) */
export const yearEndOf = (p: { name: string; lat: number | null; lng: number | null }, iso: string): YearEndClosure | null =>
  YEAR_END.find((x) => inside(x, iso) && (p.name === x.name || p.name === x.ja || (haversineKm(x, p) ?? 9) < 0.12)) ?? null;

/** 그날 문을 닫는 곳 — 메모에 적은 휴무, 또는 발표된 연말연시 휴관. 일부만 쉬는 곳(오사카성 천수각)은 그 이름일 때만 */
export function shutOn(p: { name: string; alias?: string | null; lat: number | null; lng: number | null; notes: string | null }, iso: string): boolean {
  if (closedOn(p.notes, iso)) return true;
  const x = yearEndOf(p, iso);
  return !!x && (!x.part || `${p.name} ${p.alias ?? ""}`.includes(x.part));
}

export const shutOnDay = (p: Parameters<typeof shutOn>[0] | undefined, iso: string) => !!p && shutOn(p, iso);

/** 휴무 경고 한 줄 — 메모에 안 적은 연말연시 휴관이면 언제까지 쉬는지도 */
export function shutLabel(p: Parameters<typeof shutOn>[0], iso: string): string {
  const x = closedOn(p.notes, iso) ? null : yearEndOf(p, iso);
  return x ? `연말연시 휴관 ${closureRange(x)}` : "이 날은 휴무";
}

/** 점검·공사로 길게 쉬는 명소 — 발표된 날짜만 */
export const LONG_SHUT: { ja: string; from: string; to: string }[] = [
  { ja: "神戸布引ハーブ園 ロープウェイ", from: "2027-01-23", to: "2027-02-12" },
  { ja: "森美術館", from: "2027-09-24", to: "2028-04-20" },
];

/** 그날 이 명소가 통째로 쉬는지 */
export const shutYearEnd = (ja: string, iso: string): boolean =>
  YEAR_END.some((x) => x.ja === ja && !x.part && inside(x, iso)) || LONG_SHUT.some((x) => x.ja === ja && iso >= x.from && iso <= x.to);
