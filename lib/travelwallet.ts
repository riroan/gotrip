// 트래블월렛 이용내역(엑셀) → 경비. 결제만, 취소된 결제는 빼고, 가게 이름으로 분류 추정.
// 여행 기간 안의 것만, 이미 있는 경비(같은 날·통화·금액)는 건너뜀 — 손으로 적은 것·지난번에 가져온 것과 안 겹치게.

export type Category = "food" | "transport" | "shopping" | "stay" | "sight" | "living" | "etc";
export type ImportedExpense = { amount: number; currency: string; category: Category; memo: string; spentOn: string };

// 위에서부터 먼저 맞는 것 — 편의점·드럭스토어(생활)를 먼저 봐야 'LAWSON STATION' 이 교통이 안 됨,
// 서점·가게(쇼핑)를 교통보다 먼저 봐야 'METRO BOOKSTORE' 가 교통이 안 됨.
// ponytail: 영문 가게 이름 키워드 추정 — 틀리면 경비 탭에서 분류만 고치면 됨. 자주 틀리는 이름이 쌓이면 추가.
const RULES: [Category, RegExp][] = [
  ["living", /LAWSON|FAMILY ?MART|FAMIMA|SEVEN[- ]?ELEVEN|7-ELEVEN|MINISTOP|DAILY ?YAMAZAKI|NEWDAYS|AEON|MAXVALU|LIFE ?CORP|SUPERMARKET|GYOMU|MATSUMOTO ?KIYOSHI|MATSUKIYO|SUNDRUG|SUN ?DRUG|WELCIA|TSURUHA|COCOKARA|SUGI ?PHARM|DRUG|DAISO|SERIA|LAUNDRY|PHARMACY/],
  ["food", /RESTAURANT|CAFE|COFFEE|STARBUCKS|DOUTOR|TULLY|KOMEDA|SUSHI|RAMEN|ICHIRAN|IPPUDO|UDON|SOBA|YAKINIKU|YAKITORI|IZAKAYA|YOSHINOYA|MATSUYA|SUKIYA|COCOICHI|MCDONALD|MOS ?BURGER|KFC|SAIZERIYA|GYO[UZ]+A|OKONOMIYAKI|TAKOYAKI|KUSHIKATSU|TONKATSU|TEMPURA|BAKERY|BURGER|PIZZA|DINING|KITCHEN|SH?Y?OKUDO|TABLECHECK|WAGYU|YAYOIKEN|CREPE|SWEETS|YOKOCHO|\bBAR\b/],
  ["shopping", /DON ?QUIJOTE|DONKI|UNIQLO|\bG\.? ?U\b|MUJI|BIC ?CAMERA|BITSUKUKAMERA|YODOBASHI|LOFT|HANDS|DUTY ?FREE|TAX ?FREE|DEPARTMENT|HANKYU(?! ?(?:RAIL|DEN|BUS|TAXI))|DAIMARU|TAKASHIMAYA|MITSUKOSHI|ISETAN|PARCO|BOOK(?!ING)|OUTLET|SHOP|STORE|POKEMON|ANIMATE|SURUGAYA/],
  ["stay", /HOTEL|HOTERU|\bINN\b|HOSTEL|RYOKAN|AIRBNB|AGODA|BOOKING\.COM/],
  ["sight", /MUSEUM|CASTLE|TEMPLE|SHRINE|JINJA|AQUARIUM|\bZOO\b|TOWER|ONSEN|KARAOKE|TEAMLAB|UNIVERSAL|\bUSJ\b|TICKET|GARDEN|JOJY?UEN|KOEN|OBSERVATORY/],
  ["transport", /\bJR|RAILWAY|RAIL\b|METRO|SUBWAY|TRANSIT|TRAM|TRAIN|\bBUS\b|TAXI|SUICA|ICOCA|PASMO|NANKAI|KINTETSU|KEIHAN|KEIKYU|SHINKANSEN|LIMOUSINE|PARKING/],
];
export const guessCategory = (merchant: string): Category => RULES.find(([, re]) => re.test(merchant.toUpperCase()))?.[0] ?? "etc";

export function parseTravelWallet(rows: string[][]) {
  const h = rows.findIndex((r) => r.some((c) => c.startsWith("날짜")));
  if (h < 0) return null;
  const col = (name: string) => rows[h].findIndex((c) => c.startsWith(name));
  const [date, type, cur, amt, shop, approval] = ["날짜", "종류", "통화", "금액", "가맹점", "승인번호"].map(col);
  if ([date, type, cur, amt].some((i) => i < 0)) return null;
  const body = rows.slice(h + 1).filter((r) => /^\d{4}\.\d{1,2}\.\d{1,2}/.test(r[date] ?? ""));
  // 취소된 결제 — 같은 승인번호의 결제를 뺌
  const cancelled = new Set(body.filter((r) => /취소|cancel/i.test(r[type])).map((r) => r[approval]).filter(Boolean));
  const out: ImportedExpense[] = [];
  for (const r of body) {
    if (!/^결제\s*(\(|$)/.test(r[type]) || (r[approval] && cancelled.has(r[approval]))) continue;
    const amount = Number((r[amt] ?? "").replace(/[^\d.]/g, ""));
    const currency = (r[cur] ?? "").trim().toUpperCase();
    if (!amount || !/^[A-Z]{3}$/.test(currency)) continue;
    const [y, m, d] = r[date].split(".").map(Number);
    const memo = (r[shop] ?? "").trim().slice(0, 200);
    out.push({ amount, currency, category: guessCategory(memo), memo, spentOn: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` });
  }
  return out;
}

/** 여행 기간 안이면서 아직 없는 것만 — 같은 날·통화·금액의 경비 하나가 가져올 것 하나를 '이미 있음'으로 지움.
 * 현금으로 적은 건 카드 결제일 수 없어서 안 견줌 (같은 날 자판기 현금 160엔·카드 160엔) */
export function pickNew(
  items: ImportedExpense[],
  existing: { amount: number; currency: string; spentOn: string; cash?: boolean }[],
  range: { start: string; end: string },
) {
  const key = (e: { amount: number; currency: string; spentOn: string }) => `${e.spentOn.slice(0, 10)}|${e.currency}|${e.amount}`;
  const have = new Map<string, number>();
  for (const e of existing) if (!e.cash) have.set(key(e), (have.get(key(e)) ?? 0) + 1);
  const inTrip = items.filter((e) => e.spentOn >= range.start.slice(0, 10) && e.spentOn <= range.end.slice(0, 10));
  const add: ImportedExpense[] = [];
  for (const e of inTrip) {
    const n = have.get(key(e)) ?? 0;
    if (n > 0) have.set(key(e), n - 1);
    else add.push(e);
  }
  return { add, duplicate: inTrip.length - add.length, outside: items.length - inTrip.length };
}
