// 예약 확인 메일·문자 텍스트 → 예약 입력칸 추정값. 사람이 확인하고 고치는 전제의 "대충 채우기".
// 시각은 티켓에 적힌 벽시계 그대로 ("YYYY-MM-DDTHH:mm").

import { isAirport } from "@/lib/airports";

export type ParsedBooking = {
  kind?: "flight" | "stay" | "transport" | "activity";
  title?: string;
  start?: string;
  end?: string;
  location?: string;
  code?: string;
  notes?: string;
};

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const pad = (n: number) => String(n).padStart(2, "0");

const shiftDay = (iso: string, n: number) => new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

type Tok = { at: number; /** "15:00 - 23:00" 의 23:00 */ rangeEnd?: boolean; /** 여행 전 날짜 (결제한 날 등) */ past?: boolean; date?: string; time?: string; yearGiven?: boolean };

function dateTokens(text: string, year: number, anchor?: string): Tok[] {
  const out: Tok[] = [];
  // 이미 잡은 글자 범위 — "2027년 1월 3일" 안의 "1월 3일"을 연도 없는 날짜로 또 잡으면
  // 올해(2026) 1월 3일이 돼서 체크아웃이 체크인보다 앞서 버려졌음
  const taken: [number, number][] = [];
  const push = (at: number, len: number, y: number, m: number, d: number, yearGiven: boolean) => {
    if (taken.some(([a, b]) => at < b && at + len > a)) return;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      out.push({ at, date: `${y}-${pad(m)}-${pad(d)}`, yearGiven });
      taken.push([at, at + len]);
    }
  };
  // 2026-12-05 · 2026.12.05 · 2026년 12월 5일 · 2026年12月5日
  for (const m of text.matchAll(/(20\d{2})\s*[-./년年]\s*(\d{1,2})\s*[-./월月]\s*(\d{1,2})\s*[일日]?/g))
    push(m.index!, m[0].length, +m[1], +m[2], +m[3], true);
  // 12월 5일 · 12月5日
  for (const m of text.matchAll(/(?<![\d.\-/])(\d{1,2})\s*[월月]\s*(\d{1,2})\s*[일日]/g)) push(m.index!, m[0].length, year, +m[1], +m[2], false);
  // 12/20(日) 18:30 — 요일이나 시각이 바로 붙은 것만 (쪽수·개수와 헷갈리지 않게)
  for (const m of text.matchAll(/(?<![\d./-])(\d{1,2})\/(\d{1,2})(?=\s*[(（][일월화수목금토日月火水木金土]|\s+\d{1,2}[:：]\d{2})/g)) push(m.index!, m[0].length, year, +m[1], +m[2], false);
  // 05DEC26 — 항공권 영수증
  for (const m of text.matchAll(/\b(\d{1,2})(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(\d{2})\b/gi)) push(m.index!, m[0].length, 2000 + +m[3], MONTHS[m[2].toLowerCase()], +m[1], true);
  for (const m of text.matchAll(/\b(\d{1,2})\s?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s?(20\d{2})?\b/gi))
    push(m.index!, m[0].length, m[3] ? +m[3] : year, MONTHS[m[2].toLowerCase()], +m[1], !!m[3]);
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s(\d{1,2}),?\s(20\d{2})?/gi))
    push(m.index!, m[0].length, m[3] ? +m[3] : year, MONTHS[m[1].toLowerCase()], +m[2], !!m[3]);
  out.sort((a, b) => a.at - b.at);
  // 연도 없는 날짜가 앞 날짜보다 이르면 해를 넘긴 것 (12월 5일 체크인 → 1월 3일 체크아웃)
  for (let i = 1; i < out.length; i++) {
    const t = out[i];
    if (t.yearGiven) continue;
    // 연말 → 연초일 때만 (그 외 '12월 3일까지 무료 취소' 같은 이른 날짜를 내년으로 넘기지 않게)
    const prev = out[i - 1].date!;
    const prevMonth = +prev.slice(5, 7);
    const month = +t.date!.slice(5, 7);
    if (t.date! < prev && prevMonth >= 9 && month <= 4) t.date = `${+prev.slice(0, 4) + 1}${t.date!.slice(4)}`;
  }
  // 날짜가 모두 연도 없이 여행 시작보다 한 달 넘게 이르면 다음 해 (12월 출발 여행에 '1월 3일 귀국편', '3월 21일 체크인 · 4월 8일 체크아웃').
  // 하나라도 여행 무렵이면 그대로 — '10월 2일 결제 · 12월 5일 이용' 의 이용일까지 내년으로 넘겼음
  if (anchor && out.length > 0) {
    const monthBefore = shiftDay(anchor, -31);
    if (out.every((x) => x.date! < monthBefore)) for (const x of out) if (!x.yearGiven) x.date = `${+x.date!.slice(0, 4) + 1}${x.date!.slice(4)}`;
    // 1월 예약 메일에 12월 취소 마감이 같이 있으면 위에서 못 넘김 — 내년 것이 여행 무렵이면 그 날짜만 넘김
    const near = shiftDay(anchor, 75);
    for (const x of out) {
      const next = `${+x.date!.slice(0, 4) + 1}${x.date!.slice(4)}`;
      if (!x.yearGiven && x.date! < monthBefore && next <= near) x.date = next;
    }
    // 예약한 날·결제한 날·취소 마감처럼 여행 전 날짜는 빼고 봄 (여행 중 날짜가 있을 때만)
    const eve = shiftDay(anchor, -1);
    if (out.some((x) => x.date! >= eve)) for (const x of out) x.past = x.date! < eve;
  }
  return out;
}

function timeTokens(text: string): Tok[] {
  const found: { at: number; end: number; time: string }[] = [];
  const add = (m: RegExpMatchArray, ap: string, hour: number, min: number) => {
    let h = hour;
    if (/오후|午後|pm/i.test(ap) && h < 12) h += 12;
    if (/오전|午前|am/i.test(ap) && h === 12) h = 0;
    if (h < 24 && min < 60) found.push({ at: m.index!, end: m.index! + m[0].length, time: `${pad(h)}:${pad(min)}` });
  };
  for (const m of text.matchAll(/(오전|오후|午前|午後)?\s?(?<!\d)(\d{1,2})[:：](\d{2})(?!\d)\s?(am|pm)?\b/gi)) add(m, m[1] ?? m[4] ?? "", +m[2], +m[3]);
  // "오후 7시 30분" · "19時30分" · "오후 4시" ('24시간'·'2時間前' 은 시각이 아님)
  for (const m of text.matchAll(/(오전|오후|午前|午後)?\s?(?<!\d)(\d{1,2})\s?[시時](?!\s?[간間])(?:\s?(\d{1,2})\s?[분分]|\s?(반|半))?/g))
    add(m, m[1] ?? "", +m[2], m[4] ? 30 : +(m[3] ?? 0));
  found.sort((a, b) => a.at - b.at);
  return found.map((f, i) => ({ at: f.at, time: f.time, rangeEnd: i > 0 && /^\s*[-–~〜～]\s*$/.test(text.slice(found[i - 1].end, f.at)) }));
}

const USE_DAY =
  /(?:이용|방문|투어|참가|숙박|체험|관람|입장|출발|승차|사용|탑승)\s?일(?!정)|체크인|(?:이용|사용)\s?기간|check[- ]?in|チェックイン|(?:利用|来店|宿泊|入場|体験|乗車|参加)日(?!程)|date of visit|travel date|visit date/i;
const hasDate = (t: string) => dateTokens(t, 2000).length > 0;
/** 예약한 날·결제한 날·취소 조건 줄은 이용 날짜가 아님 — 다른 날짜가 남을 때만 뺌 (여행 중에 한 예약은 날짜만으론 못 가림) */
function withoutNoise(t: string): string {
  const coupon = t.replace(/^.*(?:쿠폰|포인트|coupon|クーポン|ポイント).*$/gim, (l) => (hasDate(l) ? "" : l));
  if (hasDate(coupon)) t = coupon;
  // 가는 날이 따로 적혀 있으면(그 줄이나 바로 아래에 날짜) 예약일·유효기간은 다른 날짜
  const ls = t.split("\n");
  const own = ls.some((l, i) => USE_DAY.test(l) && !/변경|취소|까지|変更|まで/.test(l) && hasDate(ls.slice(i, i + 3).join("\n")));
  // 유효기간은 "A ~ B" 만 남아야 쓰는 기간 — 하루만 적힌 건 만료일
  const drop = (l: string) => (own ? hasDate(l) : dateTokens(l, 2000).length === 1);
  const open = t.replace(/^.*(?:유효\s?기간|有効期[限間]).*$/gim, (l) => (drop(l) ? "" : l));
  if (hasDate(open)) t = open;
  const used = own || /(?:유효\s?기간|有効期[限間]).*\d/.test(t);
  const line = (words: string) => new RegExp(`(?:${words})[ \\t]*[:：]?[ \\t]*\\n?.*`, "gi");
  const paid = line("예약한\\s?날|예약\\s?접수|결제\\s?일시?|구매\\s?일시?|주문\\s?일시?|발행\\s?일|발권\\s?일|予約受付日?時?|申込日時?|支払日|発行日|booked on|booking date|payment date|issued?(?: on| date)|date of issue");
  // 식당 메일의 '예약일'·'予約日' 은 가는 날일 때가 많음 — 이용일·체크인이 따로 있을 때만 예약한 날로 봄
  const reserved = used ? [line("예약\\s?일시?|予約日時?")] : [];
  for (const re of [paid, /^.*(?:취소|환불|キャンセル|取消|cancel|refund).*$/gim, ...reserved]) {
    const rest = t.replace(re, (l) => (hasDate(l) ? "" : l));
    if (hasDate(rest)) t = rest;
  }
  return t;
}

// 라벨·인사말·번호·날짜가 아닌 첫 짧은 줄
const firstNameLine = (t: string) =>
  t.split("\n").map((l) => l.trim()).find((l) => l.length >= 3 && l.length <= 60 && !/[:：]|^[\d\s.,/-]+$|\d{1,2}[:：]\d{2}|^(?:20\d{2}\s*[년年]\s*)?\d{1,2}\s*[월月]\s*\d{1,2}\s*[일日]|예약|확정|확인|내역|안내|바우처|결제|발권|booking|confirm|reservation|voucher|payment|予約/i.test(l));

/** anchor: 여행 시작일(YYYY-MM-DD…) — 연도 없는 날짜가 그보다 한참 이르면 다음 해로 */
export function parseBookingText(text: string, fallbackYear = new Date().getFullYear(), anchor?: string): ParsedBooking {
  const r: ParsedBooking = {};
  // "PM 07:00" — 시각 앞의 AM/PM. 그대로 두면 편명(PM07)으로 읽음
  const t = text.replace(/\r/g, "").replace(/(?<!\d\s?)\b([ap])\.?m\.?\s?(\d{1,2}[:：]\d{2})(?!\s?[ap]\.?m)/gi, (_, ap: string, hm: string) => `${/p/i.test(ap) ? "오후" : "오전"} ${hm}`);

  const isStay = /호텔|숙소|체크인|체크아웃|check[- ]?in|check[- ]?out|hotel|resort|inn\b|hostel|airbnb|에어비앤비|료칸|ryokan|チェックイン|チェックアウト|宿泊|ホテル|旅館|宿名|施設名/i.test(t);
  const trainName = /(のぞみ|ひかり|こだま|みずほ|さくら|はやぶさ|かがやき|はるか|ラピート|KTX|SRT)[ \t]?(\d{1,4})(?!\d|\s?[号호][店점실室]|\s?[年月년월]|\s?[/:：.-]\d)/i.exec(t) ??
    /(노조미|히카리|고다마|미즈호|사쿠라|하야부사|가가야키|하루카|라피트)[ \t]?(\d{1,4})\s?호(?![차점실관])/.exec(t) ??
    // 가게 이름(Sushi Haruka)일 수도 있어 열차 이야기가 있을 때만
    (/shinkansen|train|express|\bjr\b|\bcar\b|\bseat/i.test(t) ? /\b(NOZOMI|HIKARI|KODAMA|MIZUHO|SAKURA|HAYABUSA|KAGAYAKI|HARUKA)[ \t]?(\d{1,3})\b(?!\s*[-./:]\d|\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i.exec(t) : null);
  const isTrain = !!trainName || /ktx|srt|신칸센|新幹線|shinkansen|열차|기차|train|jr\b|号車/i.test(t);
  const flightNo = /\b((?:[A-Z]{2}|[A-Z]\d|\d[A-Z]))\s?(\d{2,4})\b/.exec(t);
  const route =
    /\b([A-Z]{3})\s*(?:→|->|–|—|-|~|to)\s*([A-Z]{3})\b/.exec(t) ??
    // "인천(ICN) 12월 5일 08:00 → 오사카/간사이(KIX)" — 괄호 속 공항 코드 두 개
    /\(([A-Z]{3})\)[^()\n]*?(?:→|->|~|to|\s[-–—]\s)[^()\n]*?\(([A-Z]{3})\)/.exec(t);

  if (route || (flightNo && !isStay && !isTrain)) r.kind = "flight";
  else if (isStay) r.kind = "stay";
  else if (isTrain) r.kind = "transport";
  // 식당·체험 예약 메일 (TableCheck·食べログ·ホットペッパー·캐치테이블): 인원 수나 가게 이름 칸이 있으면
  else if (/\d\s*名様?|ご来店|来店日時|ご?予約日時|予約人数|店舗名|店名|인원\s*[:：]?\s*\d|\d\s*명\s*예약|매장명|party of \d|table for \d|guests?\s*[:：]\s*\d/i.test(t)) r.kind = "activity";

  // 입장권·투어 바우처 (Klook·KKday·공식 사이트 티켓)
  else if (/입장권|이용권|티켓|투어|바우처|이용일|voucher|e-?ticket|\btickets?\b|\bpass\b|date of visit|admission|klook|kkday/i.test(t)) r.kind = "activity";
  // 고속버스·페리 — 식당·입장권 글에 '버스 정류장' 이 섞여 있을 수 있어 맨 마지막에
  else if (/버스|\bbus\b|バス|페리|ferry|フェリー/i.test(t)) r.kind = "transport";

  const ref = /(?:예약\s?번호|확인\s?번호|예약\s?코드|확인\s?코드|確認番号|바우처\s?번호|주문\s?번호|voucher(?:\s?(?:number|no\.?|code))?|order\s?(?:number|no\.?|id)|予約番号|confirmation(?:\s?(?:number|no\.?|code))?|booking\s?(?:ref(?:erence)?|number|no\.?|code)|reservation\s?(?:number|no\.?|code)|pnr)[ \t]*[:：#]?[ \t]*\n?[ \t]*((?=[A-Z0-9.-]*\d)[A-Z0-9][A-Z0-9.-]{4,20})/i.exec(t)?.[1]?.replace(/\.$/, "");

  if (r.kind === "flight") {
    if (route) r.title = `${route[1]} → ${route[2]}`;
    else {
      // 화살표 없이 "오사카(간사이) KIX 출발 … 서울(인천) ICN 도착" — 아는 공항 코드 두 개를 나온 순서대로
      const codes = [...new Set([...t.matchAll(/\b[A-Z]{3}\b/g)].map((m) => m[0]).filter(isAirport))];
      if (codes.length === 2) r.title = `${codes[0]} → ${codes[1]}`;
    }
    if (flightNo) r.code = `${flightNo[1]}${flightNo[2]}`;
    // "좌석 23A" · "Seat: 23A" · "座席 23A"
    const seat = /(?:좌석|座席|seat)(?:\s?(?:번호|番号|number|no\.?))?[ \t]*[:：]?[ \t]*(\d{1,2}[A-K])\b/i.exec(t)?.[1];
    const notes = [ref && `예약번호 ${ref}`, seat && `좌석 ${seat.toUpperCase()}`].filter(Boolean).join(" · ");
    if (notes) r.notes = notes;
    const term = /(?:터미널|terminal)\s?([0-9A-Z]{1,2})/i.exec(t);
    if (term) r.location = `터미널 ${term[1]}`;
  } else {
    if (ref) r.code = ref;
    if (r.kind === "transport" && trainName) {
      r.title = `${trainName[1]} ${trainName[2]}${/[가-힣]|KTX|SRT/i.test(trainName[0]) ? "호" : "号"}`;
      // 7号車 5番A席 · 7호차 5A
      const seat = /(\d{1,2})\s?(?:号車|호차)\s*(\d{1,2})\s?番?\s?([A-E])\s?席?/.exec(t);
      if (seat) r.notes = `${seat[1]}호차 ${seat[2]}${seat[3]}`;
      // 東京（10:00発）→京都（12:15着） · 東京 10:00発 京都 12:15着 — 역 이름을 제목에
      const from = /([一-龥ぁ-んァ-ヶー]{1,8})\s*(?:\d{1,2}月\d{1,2}日\s*)?[（(]?\s*\d{1,2}[:：]\d{2}\s*発/.exec(t)?.[1];
      const to = /([一-龥ぁ-んァ-ヶー]{1,8})\s*(?:\d{1,2}月\d{1,2}日\s*)?[（(]?\s*\d{1,2}[:：]\d{2}\s*着/.exec(t)?.[1];
      if (from && to && from !== to) r.title += ` ${from}→${to}`;
    }
    // 열차 이름이 없는 교통편 (고속버스·페리) — 회사·노선 이름이 든 첫 줄
    if (r.kind === "transport" && !trainName) r.title = firstNameLine(t);
    if (r.kind === "activity") {
      const shop = /(?:店舗名|店名|ご予約店舗|매장명|매장|restaurant)\s*[:：]\s*(.+)/i.exec(t)?.[1]?.trim();
      if (shop) r.title = shop.slice(0, 100);
      // 이름 칸이 없으면 (입장권·바우처) 첫 줄 중 라벨·인사말·번호가 아닌 짧은 줄 — 추측이라 저장 전에 고치는 전제
      if (!r.title) r.title = firstNameLine(t);
      const party = /(\d{1,2})\s*名様?|인원\s*[:：]?\s*(\d{1,2})|(\d{1,2})\s*명|party of (\d{1,2})|table for (\d{1,2})|guests?\s*[:：]\s*(\d{1,2})/i.exec(t);
      const n = party?.slice(1).find(Boolean);
      if (n) r.notes = `${n}명`;
      const addr = /(?:주소|address|住所|所在地)\s*[:：]?\s*(.+)/i.exec(t)?.[1]?.trim();
      if (addr) r.location = addr.slice(0, 200);
    }
    if (r.kind === "stay") {
      // '宿泊施設名：…' 처럼 이름 칸이 있으면 그걸, 없으면 숙소 단어가 든 짧은 줄
      const labeled = /(?:宿泊施設名|施設名|宿名|ホテル名|숙소명|호텔명|property|hotel name)\s*[:：]?\s*(.+)/i.exec(t)?.[1]?.trim();
      const line =
        labeled ??
        t.split("\n").map((l) => l.trim()).find((l) => /호텔|hotel|resort|inn\b|hostel|료칸|ryokan|ホテル|旅館/i.test(l) && l.length <= 80 && !/체크|check|チェック/i.test(l));
      // "Your booking is confirmed! Hotel …" 같은 인사말 앞부분은 떼기
      if (line) r.title = line.replace(/^(숙소|호텔명?|hotel(?: name)?)\s*[:：]\s*/i, "").replace(/^.*?(?:confirmed|확정|완료|予約|thank you|감사)[^!！]*[!！]\s+/i, "").slice(0, 100);
      // 에어비앤비: 숙소 이름 칸이 없고 "호스트: Makiko 님" 만 있음
      const host = /호스트\s*[:：]\s*(\S+)|hosted by\s+(\S+)/i.exec(t);
      if (!r.title && host) r.title = `에어비앤비 — 호스트 ${host[1] ?? host[2]}`;
      // 숙소 단어가 없는 이름 ("도미인 프리미엄 난바") — 체크인 줄 바로 앞의, 라벨·숫자뿐이 아닌 짧은 줄
      // ponytail: 추측이라 틀릴 수 있음 — 저장 전에 제목 칸에서 고치는 전제. 사이트별 규칙은 틀린 사례가 쌓이면
      if (!r.title) {
        const ls = t.split("\n").map((l) => l.trim()).filter(Boolean);
        const at = ls.findIndex((l) => /체크인|check[- ]?in|チェックイン/i.test(l));
        const guess = ls.slice(0, Math.max(at, 0)).reverse().find((l) => l.length >= 3 && l.length <= 60 && !/[:：]|^\S+\.(com|net|jp|kr)$|^[\d\s.,-]+$|예약|확정|확인|세부|정보|내역|일정|안내|booking|confirm|details|reservation|itinerary|予約|詳細/i.test(l));
        if (guess) r.title = guess;
      }
      const labeled2 = /(?:주소|address|住所|所在地)\s*[:：]?\s*(.+)/i.exec(t)?.[1]?.trim();
      // 라벨 없는 주소 — 우편번호(〒, 810-0005)가 든 가장 긴 줄. "주소 복사하기" 같은 버튼 글자는 주소가 아님
      const postal = t
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => /〒|(?<![\d-])\d{3}-\d{4}(?![\d-])/.test(l) && l.length >= 10 && l.length <= 200)
        .sort((a, b) => b.length - a.length)[0];
      const addr = labeled2 && /\d/.test(labeled2) ? labeled2 : (postal ?? labeled2);
      if (addr) r.location = addr.slice(0, 200);
    }
  }

  // 날짜·시각을 글 순서대로 엮기: 시각은 바로 앞(없으면 가장 가까운) 날짜에 붙임
  // "무료 취소: 3월 10일 23:59까지" 줄은 체크인 날짜가 아님 — 날짜 찾기에서 빼고 메모로 (예약 카드가 마감 D-day 를 보여 줌)
  const cancelLine = t.split("\n").find((l) => /무료\s*취소|free cancell?ation|無料キャンセル|キャンセル無料/i.test(l) && /\d/.test(l));
  const cancelBy = cancelLine ? dateTokens(cancelLine, fallbackYear, anchor)[0]?.date : undefined;
  if (cancelLine && cancelBy) {
    r.notes = [r.notes, `무료 취소 ${Number(cancelBy.slice(5, 7))}/${Number(cancelBy.slice(8, 10))}까지`].filter(Boolean).join(" · ");
    return { ...parseBookingText(t.replace(cancelLine, ""), fallbackYear, anchor), notes: r.notes };
  }
  const body = withoutNoise(t);
  const allDates = dateTokens(body, fallbackYear, anchor).sort((a, b) => a.at - b.at);
  const dates = allDates.filter((d) => !d.past);
  const times = timeTokens(body).filter((tt) => !allDates.some((d) => tt.at >= d.at && tt.at < d.at + 4));
  let stamps: string[] = [];
  const ends = new Set<string>(); // 구간의 끝 시각
  for (const tt of times) {
    const before = allDates.filter((d) => d.at <= tt.at).pop() ?? dates[0];
    if (!before || before.past) continue; // "결제일 10월 2일 14:03"
    stamps.push(`${before.date}T${tt.time}`);
    if (tt.rangeEnd) ends.add(`${before.date}T${tt.time}`);
  }
  if (r.kind === "stay" && stamps[0]) {
    // "체크인 (15:00 - 23:00) · 체크아웃 (07:00 - 11:00)" — 체크인은 첫 시각, 체크아웃은 다음 날 이후의 첫 시각(구간이면 끝)
    const i = stamps.findIndex((x) => x.slice(0, 10) > stamps[0].slice(0, 10));
    const out = i < 0 ? undefined : ends.has(stamps[i + 1]) && stamps[i + 1].slice(0, 10) === stamps[i].slice(0, 10) ? stamps[i + 1] : stamps[i];
    stamps = out ? [stamps[0], out] : [stamps[0]];
  }
  if (stamps.length === 0 && dates.length > 0) {
    // 시각 없는 숙소: 체크인 15:00 / 체크아웃 11:00 기본
    const d = [...new Set(dates.map((x) => x.date!))];
    stamps.push(`${d[0]}T${r.kind === "stay" ? "15:00" : "09:00"}`);
    if (d[1]) stamps.push(`${d[1]}T${r.kind === "stay" ? "11:00" : "09:00"}`);
  }
  const uniq = [...new Set(stamps)];
  if (uniq[0]) r.start = uniq[0];
  if (uniq[1] && uniq[1] > uniq[0]) r.end = uniq[1];
  // 체크인엔 시각이 있는데 체크아웃은 날짜만 (じゃらん "チェックアウト日：3月27日") — 체크인 뒤의 첫 날짜를 11:00 으로
  if (r.kind === "stay" && r.start && !r.end) {
    const later = dates.map((d) => d.date!).find((d) => d > r.start!.slice(0, 10));
    if (later) r.end = `${later}T11:00`;
  }
  // 체크아웃 날짜 없이 '2泊·2박·2 nights' 만 있으면 체크인 + n일 (체크아웃 시각은 보통 11:00 — 확인 전제)
  const nights = /(\d{1,2})\s*(?:泊|박|nights?)/i.exec(t);
  if (r.kind === "stay" && r.start && !r.end && nights) {
    const d = new Date(`${r.start.slice(0, 10)}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + Number(nights[1]));
    r.end = `${d.toISOString().slice(0, 10)}T11:00`;
  }
  return r;
}

/** 왕복 항공권 메일이면 [가는 편, 돌아오는 편], 아니면 하나만. 돌아오는 편 = 첫 구간을 뒤집은 구간이 뒤에 또 나올 때 */
export function parseBookings(text: string, fallbackYear = new Date().getFullYear(), anchor?: string): ParsedBooking[] {
  const t = text.replace(/\r/g, "");
  const whole = parseBookingText(t, fallbackYear, anchor);
  if (whole.kind !== "flight") return [whole];
  const routes = [
    ...t.matchAll(/\b([A-Z]{3})\s*(?:→|->|–|—|-|~|to)\s*([A-Z]{3})\b/g),
    ...t.matchAll(/\(([A-Z]{3})\)[^()\n]*?(?:→|->|~|to|\s[-–—]\s)[^()\n]*?\(([A-Z]{3})\)/g),
  ].sort((a, b) => a.index - b.index);
  const out = routes[0];
  let back = out && routes.find((r) => r.index > out.index && r[1] === out[2] && r[2] === out[1]);
  let from = out?.index ?? 0;
  if (!out) {
    // 화살표 없이 "ICN 출발 … KIX 도착 / KIX 출발 … ICN 도착"
    const codes = [...t.matchAll(/\b([A-Z]{3})\b/g)].filter((m) => isAirport(m[1])).filter((m, i, a) => a[i - 1]?.[1] !== m[1] || i % 2 === 0);
    const [a, b] = codes;
    const i = codes.findIndex((m, k) => k >= 2 && m[1] === b[1] && codes[k + 1]?.[1] === a[1]);
    if (a && b && a[1] !== b[1] && i > 0) {
      from = a.index;
      back = Object.assign([codes[i][0], b[1], a[1]] as unknown as RegExpExecArray, { index: codes[i].index });
    }
  }
  if (!back) return [whole];
  // 편명 두 개가 한곳에 모여 있어도 적힌 순서대로 가는 편·오는 편
  const nos = [...new Set([...t.matchAll(/\b(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\d{3,4}\b/g)].map((m) => m[0]))];
  const leg = (p: ParsedBooking, i: number, title: string): ParsedBooking => ({ ...p, kind: "flight", title, ...(nos.length === 2 ? { code: nos[i] } : {}) });
  // 돌아오는 편이 시작하는 줄 — 편명·날짜가 구간보다 윗줄에 있으면 몇 줄 위까지 올라가며 찾음
  let cut = t.lastIndexOf("\n", back.index) + 1;
  for (let up = 0; up < 4 && cut > from; up++) {
    const [a, b] = [t.slice(0, cut), t.slice(cut)].map((x) => parseBookingText(x, fallbackYear, anchor));
    if (a.start && b.start && b.start > a.start && !(a.code && !b.code)) {
      const ref = /예약번호 \S+/.exec(whole.notes ?? "")?.[0];
      const withRef = (p: ParsedBooking): ParsedBooking =>
        ref && !p.notes?.includes("예약번호") ? { ...p, notes: [ref, p.notes].filter(Boolean).join(" · ") } : p;
      return [withRef(leg(a, 0, `${back[2]} → ${back[1]}`)), withRef(leg(b, 1, `${back[1]} → ${back[2]}`))];
    }
    cut = t.lastIndexOf("\n", cut - 2) + 1;
  }
  return [whole];
}
