// 캘린더 구독(webcal) 피드 — 아이폰 캘린더·위젯·워치에 일정이 따라오게. .ics 를 한 번 넣는 것(lib/ics.ts)과
// 달리 캘린더 앱이 스스로 다시 받아 감. 예약번호·메모·경비는 안 실음 (주소가 새어도 일정만 보이게).
import { noPickup, osakaStays } from "@/lib/garbage";
import { alarmFor, checkoutAlarm, escapeIcs, foldLine, KIND_LABEL } from "@/lib/ics";
import { placeLabel } from "@/lib/place-label";
import { garbageOn, parseGarbage } from "@/lib/weekday-notes";

export type FeedTrip = {
  id: number;
  title: string;
  notes: string | null;
  /** 담은 숙소 — 쓰레기 분류 도시 */
  places?: { lat: number | null; lng: number | null; address: string | null }[];
  days: {
    id: number;
    date: Date;
    title: string | null;
    items: {
      id: number;
      startTime: string | null;
      durationMin: number | null;
      place: { name: string; alias: string | null; address: string | null };
    }[];
  }[];
  bookings: {
    id: number;
    kind: string;
    title: string;
    startAt: Date;
    endAt: Date | null;
    localTime: boolean;
    location: string | null;
  }[];
};

type FeedEvent = {
  uid: string;
  /** 종일이면 "20261224", 시각이 있으면 "20261224T100000"(벽시계) 또는 끝에 Z */
  start: string;
  end: string;
  summary: string;
  location?: string | null;
  description?: string;
  /** 시작 기준 알림 — "-PT1H" */
  alarm?: string;
};

const HOUR = 3_600_000;
const compact = (d: Date) => d.toISOString().slice(0, 19).replace(/[-:]/g, "");
const dayOnly = (d: Date) => compact(d).slice(0, 8);
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);

function tripEvents(trip: FeedTrip): FeedEvent[] {
  const out: FeedEvent[] = [];
  const garbage = parseGarbage(trip.notes);
  const city = osakaStays(trip.title, trip.places ?? []);
  // 전날 밤 잔 곳이 일주일 미만(호텔)이면 쓰레기를 내놓을 일이 없음 — Today 카드와 같은 기준
  const day10 = (d: Date) => d.toISOString().slice(0, 10);
  const inHotel = (iso: string) =>
    trip.bookings.some((b) => b.kind === "stay" && b.endAt && day10(b.startAt) < iso && iso <= day10(b.endAt) && +b.endAt - +b.startAt < 6.5 * 24 * HOUR);
  trip.days.forEach((day, i) => {
    const iso = day.date.toISOString().slice(0, 10);
    const where = `${trip.title} · Day ${i + 1}`;
    const allDay = { start: dayOnly(day.date), end: dayOnly(plus(day.date, 24 * HOUR)) };

    // 시각을 안 정한 곳과 하루 이름은 종일 일정 하나로
    const untimed = day.items.filter((it) => !it.startTime).map((it) => placeLabel(it.place));
    if (day.title || untimed.length > 0) {
      const names = untimed.length > 3 ? `${untimed.slice(0, 3).join(" · ")} 외 ${untimed.length - 3}곳` : untimed.join(" · ");
      out.push({
        uid: `day-${day.id}`,
        ...allDay,
        summary: day.title ?? names,
        description: [where, day.title && untimed.length > 0 ? untimed.join("\n") : ""].filter(Boolean).join("\n"),
      });
    }

    for (const it of day.items) {
      if (!it.startTime) continue;
      const start = new Date(`${iso}T${it.startTime}:00Z`);
      if (Number.isNaN(start.getTime())) continue;
      out.push({
        uid: `item-${it.id}`,
        start: compact(start),
        end: compact(plus(start, (it.durationMin || 60) * 60_000)),
        summary: placeLabel(it.place),
        location: it.place.address ?? it.place.name,
        description: where,
      });
    }

    const kinds = garbage.length > 0 && !inHotel(iso) ? [...new Set(garbageOn(garbage, iso))] : [];
    // 아침 8시까지 내놓는 곳이 많아 7시에
    if (kinds.length > 0) out.push({ uid: `garbage-${day.id}`, ...allDay, summary: `🗑️ ${kinds.join(" · ")}${noPickup(iso, city) ? " (연말연시 — 걷는지 확인)" : ""}`, description: where, alarm: "PT7H" });
  });

  for (const b of trip.bookings) {
    const at = (d: Date) => (b.localTime ? compact(d) : `${compact(d)}Z`);
    const icon = KIND_LABEL[b.kind] ?? "";
    const base = { location: b.location, description: trip.title };
    if (b.kind === "stay") {
      // 한 달 숙소가 달력을 통째로 덮지 않게 체크인·체크아웃만
      out.push({ uid: `booking-${b.id}`, start: at(b.startAt), end: at(plus(b.startAt, HOUR)), summary: `${icon} 체크인 ${b.title}`.trim(), ...base });
      if (b.endAt && b.endAt > b.startAt)
        out.push({ uid: `booking-${b.id}-out`, start: at(b.endAt), end: at(plus(b.endAt, HOUR / 2)), summary: `${icon} 체크아웃 ${b.title}`.trim(), ...base, alarm: b.localTime ? checkoutAlarm(b.endAt.toISOString()) : undefined });
      continue;
    }
    // 도착 시각은 도착지 기준이라 시차가 있으면 출발보다 이를 수 있음 — 그땐 1시간짜리로
    const end = b.endAt && b.endAt > b.startAt ? b.endAt : plus(b.startAt, HOUR);
    out.push({
      uid: `booking-${b.id}`,
      start: at(b.startAt),
      end: at(end),
      summary: `${icon} ${b.title}`.trim(),
      ...base,
      alarm: alarmFor(b),
    });
  }
  return out;
}

export function calendarFeed(trips: FeedTrip[], now = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//gotrip//feed//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:gotrip",
    // 몇 시간마다 다시 받을지 — 참고만 하는 앱이 많음 (아이폰은 자기 설정을 따름)
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  const stamp = `${compact(now)}Z`;
  for (const e of trips.flatMap(tripEvents)) {
    const type = e.start.length === 8 ? ";VALUE=DATE" : "";
    lines.push(
      "BEGIN:VEVENT",
      `UID:gotrip-${e.uid}@gotrip`,
      `DTSTAMP:${stamp}`,
      `DTSTART${type}:${e.start}`,
      `DTEND${type}:${e.end}`,
      `SUMMARY:${escapeIcs(e.summary)}`,
    );
    if (e.location) lines.push(`LOCATION:${escapeIcs(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeIcs(e.description)}`);
    // 종일 일정이 '바쁨'으로 잡히지 않게
    if (type) lines.push("TRANSP:TRANSPARENT");
    if (e.alarm) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeIcs(e.summary)}`, `TRIGGER:${e.alarm}`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
