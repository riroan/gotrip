// 공항 코드 → 나라 — 같은 나라 두 공항이면 국내선 (공항 도착 권장: 국내선 1시간·국제선 2시간 전).
// 한국인 여행자가 자주 쓰는 곳 위주. 모르는 코드면 국제선으로 봄 (일찍 가는 쪽이 안전).
const COUNTRY: Record<string, string> = {};
const add = (country: string, codes: string) => codes.split(" ").forEach((c) => (COUNTRY[c] = country));
add("KR", "ICN GMP PUS CJU TAE CJJ KWJ MWX RSU USN YNY WJU KPO HIN");
add("JP", "HND NRT KIX ITM UKB NGO CTS FUK OKA KOJ SDJ HIJ KMJ OIT MYJ TAK KMQ AOJ AKJ OKJ ISG MMY NGS KMI FSZ IBR TOY UBJ HSG");
add("TW", "TPE TSA KHH RMQ TNN HUN MZG KNH");
add("TH", "BKK DMK HKT CNX USM KBV HDY CEI UTH UBP");
add("VN", "SGN HAN DAD CXR PQC HPH VCA HUI DLI VII");

/** 제목 등에서 'ICN → KIX' 경로를 찾아 국내선인지 (판단 불가면 false) */
export function isDomesticRoute(text: string): boolean {
  const m = /\b([A-Z]{3})\s*(?:→|->|–|—|-|~|to)\s*([A-Z]{3})\b/.exec(text);
  if (!m) return false;
  const a = COUNTRY[m[1]];
  return !!a && a === COUNTRY[m[2]];
}
