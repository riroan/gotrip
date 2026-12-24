// 신칸센 — '노조미' 는 붐비는 때 자유석을 아예 없앰(전 좌석 지정석). 자유석 표만 사면 서서 가야 함.
// 기간은 해마다 JR 발표라 확인한 것만 적음 (2026년도: 2026.4–2027.3). 히카리·고다마는 늘 자유석이 있음.
const NOZOMI_RESERVED: [string, string][] = [
  ["2026-12-25", "2027-01-05"],
  ["2027-01-09", "2027-01-11"],
  ["2027-03-20", "2027-03-22"],
];

/** 그날 노조미에 자유석이 없는지 */
export const nozomiReserved = (iso: string): boolean => NOZOMI_RESERVED.some(([a, b]) => iso >= a && iso <= b);

/** 다른 도시로 옮기기 전날 — 신칸센 표 한 줄 */
export const shinkansenTip = (iso: string): string =>
  nozomiReserved(iso)
    ? "신칸센이면 오늘 지정석부터 — 이날 노조미는 자유석이 없어. 히카리·고다마엔 있어"
    : "신칸센 지정석은 스마트EX·역 매표기에서 미리, 자유석은 당일 OK";

// 큰 짐 자리를 골라야 하는 노선 — 도카이도·산요·규슈. 도호쿠·호쿠리쿠(하야부사·가가야키 등)는 없음
const BIG_BAG = /신칸센|新幹線|shinkansen|노조미|히카리|고다마|미즈호|사쿠라호|のぞみ|ひかり|こだま|みずほ|さくら\s?\d/i;
const NO_RULE = /도호쿠|호쿠리쿠|조에쓰|홋카이도|야마가타|아키타|센다이|가나자와|나가노|니가타|모리오카|삿포로|하코다테|가루이자와|아오모리|도야마|쓰루가|후쿠이|하치노헤|후쿠시마|고리야마|우쓰노미야|다카사키|유자와|신조|하야부사|가가야키|하쿠타카|야마비코|나스노|하야테|고마치|쓰바사|東北|北陸|上越|北海道|仙台|金沢|長野|新潟|軽井沢|はやぶさ|かがやき|はくたか|やまびこ|富山|敦賀|福井|八戸|福島|郡山|宇都宮|高崎|湯沢|はやて|こまち|つばさ|なすの|とき\s?\d/;
const TOLD = /特大荷物|특대\s?(?:수하물|짐|화물)|짐칸|큰\s?짐/;

/** 신칸센 예약에 덧붙일 큰 짐 한 줄 (없으면 null) — 메모에 이미 적었으면 안 함 */
export function bigBagTip(b: { kind: string; title: string; location: string | null; notes: string | null }): string | null {
  const text = `${b.title} ${b.location ?? ""}`;
  if (b.kind !== "transport" || !BIG_BAG.test(text) || NO_RULE.test(text) || TOLD.test(`${text} ${b.notes ?? ""}`)) return null;
  return "세 변 합이 160cm 넘는 캐리어는 짐칸 딸린 자리로 — 추가 요금은 없고, 안 고르면 1,000엔";
}
