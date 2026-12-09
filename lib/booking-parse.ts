// 예약 확인 메일·문자 텍스트 → 예약 입력칸 추정값. 사람이 확인하고 고치는 전제의 "대충 채우기".
// 시각은 티켓에 적힌 벽시계 그대로 ("YYYY-MM-DDTHH:mm").

export type ParsedBooking = {
  kind?: "flight" | "stay" | "transport";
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

type Tok = { at: number; date?: string; time?: string };

function dateTokens(text: string, year: number): Tok[] {
  const out: Tok[] = [];
  const push = (at: number, y: number, m: number, d: number) => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.push({ at, date: `${y}-${pad(m)}-${pad(d)}` });
  };
  for (const m of text.matchAll(/(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?/g))
    push(m.index!, +m[1], +m[2], +m[3]);
  for (const m of text.matchAll(/(?<![\d.\-/])(\d{1,2})월\s*(\d{1,2})일/g)) push(m.index!, year, +m[1], +m[2]);
  for (const m of text.matchAll(/\b(\d{1,2})\s?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s?(20\d{2})?\b/gi))
    push(m.index!, m[3] ? +m[3] : year, MONTHS[m[2].toLowerCase()], +m[1]);
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s(\d{1,2}),?\s(20\d{2})?/gi))
    push(m.index!, m[3] ? +m[3] : year, MONTHS[m[1].toLowerCase()], +m[2]);
  // 같은 위치에서 여러 패턴이 겹치면 하나만
  return out.filter((t, i) => out.findIndex((u) => Math.abs(u.at - t.at) < 3) === i);
}

function timeTokens(text: string): Tok[] {
  const out: Tok[] = [];
  for (const m of text.matchAll(/(오전|오후)?\s?\b(\d{1,2}):(\d{2})\s?(am|pm)?\b/gi)) {
    let h = +m[2];
    const ap = (m[1] ?? m[4] ?? "").toLowerCase();
    if ((ap === "오후" || ap === "pm") && h < 12) h += 12;
    if ((ap === "오전" || ap === "am") && h === 12) h = 0;
    if (h < 24 && +m[3] < 60) out.push({ at: m.index!, time: `${pad(h)}:${m[3]}` });
  }
  return out;
}

export function parseBookingText(text: string, fallbackYear = new Date().getFullYear()): ParsedBooking {
  const r: ParsedBooking = {};
  const t = text.replace(/\r/g, "");

  const isStay = /호텔|숙소|체크인|체크아웃|check[- ]?in|check[- ]?out|hotel|resort|inn\b|hostel|airbnb|에어비앤비|료칸|ryokan/i.test(t);
  const isTrain = /ktx|srt|신칸센|新幹線|shinkansen|열차|기차|train|jr\b/i.test(t);
  const flightNo = /\b((?:[A-Z]{2}|[A-Z]\d|\d[A-Z]))\s?(\d{2,4})\b/.exec(t);
  const route = /\b([A-Z]{3})\s*(?:→|->|–|—|-|~|to)\s*([A-Z]{3})\b/.exec(t);

  if (route || (flightNo && !isStay && !isTrain)) r.kind = "flight";
  else if (isStay) r.kind = "stay";
  else if (isTrain) r.kind = "transport";

  const ref = /(?:예약\s?번호|확인\s?번호|예약\s?코드|confirmation(?:\s?(?:number|no\.?|code))?|booking\s?(?:ref(?:erence)?|number|no\.?|code)|reservation\s?(?:number|no\.?|code)|pnr)[ \t]*[:：#]?[ \t]*((?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,15})/i.exec(t)?.[1];

  if (r.kind === "flight") {
    if (route) r.title = `${route[1]} → ${route[2]}`;
    if (flightNo) r.code = `${flightNo[1]}${flightNo[2]}`;
    if (ref) r.notes = `예약번호 ${ref}`;
    const term = /(?:터미널|terminal)\s?([0-9A-Z]{1,2})/i.exec(t);
    if (term) r.location = `터미널 ${term[1]}`;
  } else {
    if (ref) r.code = ref;
    if (r.kind === "stay") {
      const line = t.split("\n").map((l) => l.trim()).find((l) => /호텔|hotel|resort|inn\b|hostel|료칸|ryokan/i.test(l) && l.length <= 60 && !/체크|check/i.test(l));
      if (line) r.title = line.replace(/^(숙소|호텔명?|hotel(?: name)?)\s*[:：]\s*/i, "");
      const addr = /(?:주소|address)\s*[:：]\s*(.+)/i.exec(t)?.[1]?.trim();
      if (addr) r.location = addr.slice(0, 200);
    }
  }

  // 날짜·시각을 글 순서대로 엮기: 시각은 바로 앞(없으면 가장 가까운) 날짜에 붙임
  const dates = dateTokens(t, fallbackYear).sort((a, b) => a.at - b.at);
  const times = timeTokens(t).filter((tt) => !dates.some((d) => tt.at >= d.at && tt.at < d.at + 4));
  const stamps: string[] = [];
  for (const tt of times) {
    const before = dates.filter((d) => d.at <= tt.at).pop() ?? dates[0];
    if (before) stamps.push(`${before.date}T${tt.time}`);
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
  return r;
}
