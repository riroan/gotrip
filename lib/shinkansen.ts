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
