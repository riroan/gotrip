// 예약 → iCalendar(.ics). iPhone 에서 열면 "모든 이벤트 추가" 로 캘린더에 한 번에.
// 시각: localTime(벽시계) 예약은 "floating time"(Z·TZID 없음)으로 — 티켓에 적힌 현지 시각이
// 폰 시간대와 상관없이 그대로 보이게 (앱 표시 방식과 같음). 예전 데이터는 UTC 순간(Z).
import { isDomesticRoute } from "@/lib/airports";

export type IcsBooking = {
  id: number;
  kind: string;
  title: string;
  startAt: string;
  endAt: string | null;
  localTime: boolean;
  location: string | null;
  code: string | null;
  notes: string | null;
};

const stamp = (iso: string) => iso.slice(0, 19).replace(/[-:]/g, ""); // YYYYMMDDTHHMMSS

function icsTime(iso: string, localTime: boolean): string {
  const d = new Date(iso).toISOString();
  return localTime ? stamp(d) : `${stamp(d)}Z`;
}

export function escapeIcs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// RFC 5545: 75 옥텟 넘는 줄은 접기 (CRLF + 공백). UTF-8 바이트 기준, 글자 중간에서 자르지 않음.
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length === 0 ? 75 : 74)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export const KIND_LABEL: Record<string, string> = { flight: "✈️", stay: "🏨", transport: "🚆", activity: "🎟️" };

/** 시작 기준 알림 — 비행기는 공항에 있어야 할 시각(국제선 2시간·국내선 1시간 전)보다 일찍, 나설 때쯤. 식당·체험은 1시간, 교통은 30분 전 */
export function alarmFor(b: { kind: string; title: string; location: string | null }): string {
  if (b.kind === "flight") return isDomesticRoute(`${b.title} ${b.location ?? ""}`) ? "-PT2H" : "-PT4H";
  return b.kind === "activity" ? "-PT1H" : "-PT30M";
}
/** 체크아웃은 전날 저녁 8시에 — 한 달 묵은 짐은 아침에 싸면 늦음 */
export const checkoutAlarm = (wall: string) => `-PT${4 * 60 + Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16))}M`;

/** opens: 메모의 '예약 오픈: 2/10' — 종일 일정 + 그날 09:00 알림 (앱을 안 열어도 캘린더가 알려 줌) */
export function bookingsToIcs(
  tripTitle: string,
  bookings: IcsBooking[],
  now = new Date(),
  opens: { id: number; title: string; date: string; label?: string; /** UID 앞머리 — 종류가 다른데 id 가 겹칠 때 */ uid?: string }[] = [],
): string {
  const dtstamp = `${stamp(now.toISOString())}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//gotrip//bookings//KO",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escapeIcs(tripTitle)}`,
  ];
  for (const b of bookings) {
    const start = new Date(b.startAt);
    const stay = b.kind === "stay";
    const out = stay && b.endAt && new Date(b.endAt) > start ? b.endAt : null;
    // 끝 시각 없으면 1시간짜리. 숙소는 한 달이 달력을 통째로 덮지 않게 체크인·체크아웃을 따로 (구독과 같은 모양)
    const endIso = !stay && b.endAt && new Date(b.endAt) > start ? b.endAt : new Date(start.getTime() + 3600_000).toISOString();
    const desc = [b.code ? `예약번호: ${b.code}` : null, b.notes].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:gotrip-booking-${b.id}@gotrip`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${icsTime(b.startAt, b.localTime)}`,
      `DTEND:${icsTime(endIso, b.localTime)}`,
      `SUMMARY:${escapeIcs(`${KIND_LABEL[b.kind] ?? ""} ${stay ? "체크인 " : ""}${b.title}`.trim())}`,
    );
    if (b.location) lines.push(`LOCATION:${escapeIcs(b.location)}`);
    if (desc) lines.push(`DESCRIPTION:${escapeIcs(desc)}`);
    if (!stay) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeIcs(b.title)}`, `TRIGGER:${alarmFor(b)}`, "END:VALARM");
    }
    lines.push("END:VEVENT");
    if (!out) continue;
    const title = escapeIcs(`${KIND_LABEL.stay} 체크아웃 ${b.title}`);
    lines.push(
      "BEGIN:VEVENT",
      `UID:gotrip-booking-${b.id}-out@gotrip`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${icsTime(out, b.localTime)}`,
      `DTEND:${icsTime(new Date(new Date(out).getTime() + 1800_000).toISOString(), b.localTime)}`,
      `SUMMARY:${title}`,
      ...(b.location ? [`LOCATION:${escapeIcs(b.location)}`] : []),
      ...(b.localTime ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, `TRIGGER:${checkoutAlarm(out)}`, "END:VALARM"] : []),
      "END:VEVENT",
    );
  }
  for (const o of opens) {
    // label: '무료 취소 마감' 처럼 다른 종류의 날짜 일정 (기본은 예약 오픈)
    const what = o.label ?? "예약 오픈";
    const next = new Date(Date.parse(`${o.date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    lines.push(
      "BEGIN:VEVENT",
      `UID:gotrip-${o.uid ?? (o.label ? "cancel" : "opens")}-${o.id}@gotrip`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${o.date.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${next.replace(/-/g, "")}`,
      `SUMMARY:${escapeIcs(`${o.label != null ? "⏰" : "🎟️"} ${o.title} ${what}`.trim())}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(`${o.title} ${what}`.trim())}`,
      "TRIGGER:PT9H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
