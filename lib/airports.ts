// 공항 코드 → 나라 — 같은 나라 두 공항이면 국내선 (공항 도착 권장: 국내선 1시간·국제선 2시간 전).
// 한국인 여행자가 자주 쓰는 곳 위주. 모르는 코드면 국제선으로 봄 (일찍 가는 쪽이 안전).
const COUNTRY: Record<string, string> = {};
const add = (country: string, codes: string) => codes.split(" ").forEach((c) => (COUNTRY[c] = country));
add("KR", "ICN GMP PUS CJU TAE CJJ KWJ MWX RSU USN YNY WJU KPO HIN");
add("JP", "HND NRT KIX ITM UKB NGO CTS FUK OKA KOJ SDJ HIJ KMJ OIT MYJ TAK KMQ AOJ AKJ OKJ ISG MMY NGS KMI FSZ IBR TOY UBJ HSG");
add("TW", "TPE TSA KHH RMQ TNN HUN MZG KNH");
add("TH", "BKK DMK HKT CNX USM KBV HDY CEI UTH UBP");
add("VN", "SGN HAN DAD CXR PQC HPH VCA HUI DLI VII");

/** 아는 공항 코드인지 — 예약 글에서 화살표 없이 적힌 경로("KIX 출발 … ICN 도착")를 읽을 때 */
export const isAirport = (code: string) => code in COUNTRY;

/** 제목 등에서 'ICN → KIX' 경로를 찾아 국내선인지 (판단 불가면 false) */
export function isDomesticRoute(text: string): boolean {
  const m = /\b([A-Z]{3})\s*(?:→|->|–|—|-|~|to)\s*([A-Z]{3})\b/.exec(text);
  if (!m) return false;
  const a = COUNTRY[m[1]];
  return !!a && a === COUNTRY[m[2]];
}

/** 공항 도착 권장 시각 — 출발 HH:MM 에서 국내선 1시간·국제선 2시간 전. 자정을 넘기면 prevDay (전날 밤). */
export function airportBy(departHHMM: string, domestic: boolean): { time: string; prevDay: boolean } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(departHHMM);
  if (!m) return null;
  const t = Number(m[1]) * 60 + Number(m[2]) - (domestic ? 60 : 120);
  const w = t < 0 ? t + 24 * 60 : t;
  return { time: `${String(Math.floor(w / 60)).padStart(2, "0")}:${String(w % 60).padStart(2, "0")}`, prevDay: t < 0 };
}

/** 돌아가는 날 공항으로 나설 때가 됐는지 — 공항 도착 권장 시각 한 시간 전부터 ('어디 갈까'·'숙소로 돌아가기'를 접음). departs: 돌아가는 날 비행기 출발. eve: 지금이 그 전날 — 자정 넘어 뜨는 비행기만 해당 */
export function headingOut(departs: string | undefined, domestic: boolean, wall: string, eve = false): boolean {
  const by = departs ? airportBy(departs, domestic) : null;
  if (!by) return false;
  if (by.prevDay !== eve) return by.prevDay;
  const min = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  return min(wall) >= min(by.time) - 60;
}
