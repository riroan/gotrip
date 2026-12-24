import { areaNamed } from "@/lib/areas";
import { soundsLike } from "@/lib/sound-match";
import { dateFormat } from "@/lib/intl";
// 예약 시각 = "벽시계 시각" — 항공권·숙소 바우처에 적힌 그 현지 시각.
// 인천 출발 10:00 / 파리 도착 15:00 을 각각 적힌 그대로 입력·표시 (TripIt 처럼).
// 저장은 그 시각을 UTC 표기 ISO 에 그대로 담음 ("…T10:00:00.000Z") → 기기 시간대가 바뀌어도
// (해외 도착 후 폰 시간대 자동 변경) 표시가 변하지 않음.
// 예전 데이터(localTime=false)는 기기 시간대 기준 실제 시각 → 예전처럼 기기 로컬로 읽음.

const pad = (n: number) => String(n).padStart(2, "0");

// "YYYY-MM-DDTHH:mm" (datetime-local 입력값) → 저장용 ISO
export function wallClockToIso(local: string): string {
  return `${local.slice(0, 16)}:00.000Z`;
}

// 저장값 → datetime-local 입력값
export function bookingIsoToInput(iso: string, localTime: boolean): string {
  // 저장값은 이미 그 모양(…T10:00:00.000Z)이라 자르기만
  if (localTime) return iso.length === 24 && iso.endsWith("Z") ? iso.slice(0, 16) : new Date(iso).toISOString().slice(0, 16);
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 목록 표시용 "M.D HH:mm"
export function formatBookingTime(iso: string, localTime: boolean): string {
  const v = bookingIsoToInput(iso, localTime); // YYYY-MM-DDTHH:mm
  const m = Number(v.slice(5, 7));
  const day = Number(v.slice(8, 10));
  return `${m}.${day} ${v.slice(11, 16)}`;
}

/** 끝나는 시각 — 시작과 같은 날이면 날짜를 또 안 적음 ("12.25 17:30 → 19:00") */
export function formatBookingEnd(startIso: string, endIso: string, localTime: boolean): string {
  const [d, t] = formatBookingTime(endIso, localTime).split(" ");
  return d === formatBookingTime(startIso, localTime).split(" ")[0] ? t : `${d} ${t}`;
}

// Today 탭용 — 특정 날짜(YYYY-MM-DD, 여행 현지)에 일어나는 예약 이벤트.
// 항공: 출발/도착, 숙소: 체크인/체크아웃, 교통: 출발(다음 날 내리면 도착도). 시각순 정렬.
export type BookingEvent<B> = { booking: B; label: string; time: string };

type BookingLike = {
  kind: string;
  startAt: string;
  endAt: string | null;
  localTime: boolean;
};

const EVENT_LABELS: Record<string, [start: string, end: string | null]> = {
  flight: ["출발", "도착"],
  stay: ["체크인", "체크아웃"],
  transport: ["출발", "도착"], // 도착은 다음 날 내릴 때만 (야간버스)
  activity: ["예약", null], // 식당·체험 — 시작 시각만
};

export function bookingEventsOn<B extends BookingLike>(
  bookings: B[],
  date: string,
): BookingEvent<B>[] {
  const out: BookingEvent<B>[] = [];
  for (const b of bookings) {
    const [startLabel, endLabel] = EVENT_LABELS[b.kind] ?? EVENT_LABELS.transport;
    const start = bookingIsoToInput(b.startAt, b.localTime);
    if (start.slice(0, 10) === date) out.push({ booking: b, label: startLabel, time: start.slice(11, 16) });
    if (b.endAt && endLabel) {
      const end = bookingIsoToInput(b.endAt, b.localTime);
      if (end.slice(0, 10) === date && !(endLabel === "도착" && b.kind !== "flight" && start.slice(0, 10) === date)) out.push({ booking: b, label: endLabel, time: end.slice(11, 16) });
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

/** 숙소를 옮기는 날 — 같은 날 한 숙소 체크아웃 + 다른 숙소 체크인 (짐 맡기기·택배 안내) */
// '예약 필요' 장소에 맞는 식당·체험 예약이 이미 있는지 — 예약 제목과 장소 이름·별명이 서로를 포함하면 같은 곳으로 봄
const GENERIC =
  /^(?:스시|초밥|라멘|우동|소바|텐동|카페|커피|규카츠|돈카츠|쿠시카츠|야키니쿠|야키토리|이자카야|스키야키|샤브샤브|오마카세|와규|스테이크|함바그|교자|장어|타코야키|다코야키|오코노미야키|피자|파스타|뷔페|브런치|식당|레스토랑|호텔|공원|시장|온천|타워|뮤지엄|파크|투어|크리스마스|연말|새해|생일|기념일|데이트|[가-힣]*(?:난바|우메다|도톤보리|신사이바시|신주쿠|시부야|긴자|교토|도쿄|오사카|나라|고베|후쿠오카|삿포로|나고야))$/;
/** 그 가게를 가리키는 말인지 — 동네·메뉴 이름만 겹친 건 같은 곳이 아님 ("기온 저녁" ≠ "기온 시조 거리") */
const telling = (w: string) => w.length >= 2 && !GENERIC.test(w) && !areaNamed(w);
export function reservedFor(bookings: { kind: string; title: string }[], names: (string | null | undefined)[]): boolean {
  const norm = (v: string) => v.toLowerCase().replace(/\s+/g, "");
  const ns = names.filter((n): n is string => !!n && n.trim().length >= 2).map(norm);
  return bookings.some((b) => {
    if (b.kind !== "activity") return false;
    const t = norm(b.title);
    if (t.length >= 2 && ns.some((n) => t.includes(n) || n.includes(t))) return true;
    // 제목은 한글, 장소는 영어·일본어 이름 ("규카츠 모토무라" = "Gyukatsu Motomura") — 낱말이 전부 맞을 때만
    const words = b.title.split(/\s+/).filter((w) => w && !/^(?:예약|점심|저녁|아침|식사|(?:점심|저녁)식사|런치|디너|방문|입장|입장권|티켓|\d+(?:명|인|시|시간|시반))$/.test(w));
    // '스시 예약' 하나로 Sushi 로 시작하는 가게가 전부 예약된 걸로 보이지 않게
    return words.some(telling) && names.some((n) => !!n && words.every((w) => norm(n).includes(norm(w)) || soundsLike(w, n)));
  });
}

type PlanTrip<P> = { places: P[]; bookings: (BookingLike & { title: string })[]; days: { date: string; items: { id: number; placeId: number; visitedAt: string | null }[] }[] };
/** 방금 적은 식당·체험 예약이 저장해 둔 곳인데 그날 일정엔 없을 때 — 그 장소와, 앞으로 다른 날에 넣어 둔 일정(planned) */
export function unplannedBooking<P extends { id: number; name: string; alias: string | null }>(
  trip: PlanTrip<P>,
  b: { kind: string; title: string; date: string },
  todayIdx: number,
): { place: P; dayIdx: number; planned: { itemId: number; dayIdx: number } | null } | null {
  const dayIdx = trip.days.findIndex((d) => d.date.slice(0, 10) === b.date);
  if (dayIdx < 0) return null;
  // '도톤보리' 처럼 동네 이름으로 저장한 곳은 "도톤보리 스시" 예약과 같은 곳이 아님
  const hits = trip.places.filter((p) => [p.name, p.alias].some((n) => !!n && telling(n.trim())) && reservedFor([b], [p.name, p.alias]));
  // 지점이 여럿이면 어디인지 모름. 그날 이미 있으면 할 일 없음
  if (hits.length !== 1 || trip.days[dayIdx].items.some((it) => it.placeId === hits[0].id)) return null;
  const later = trip.days.flatMap((d, i) => (i >= todayIdx ? d.items.filter((it) => it.placeId === hits[0].id && !it.visitedAt).map((it) => ({ itemId: it.id, dayIdx: i })) : []));
  // 그날에도 따로 예약해 뒀으면 두 번 가는 것 — 옮기지 않고 새로 넣음
  const keep = later.length === 1 && !placeBooking(trip.bookings, trip.days[later[0].dayIdx].date.slice(0, 10), [hits[0].name, hits[0].alias]);
  return { place: hits[0], dayIdx, planned: keep ? later[0] : null };
}

/** 그날 이 장소의 식당·체험 예약 */
export function placeBooking<B extends BookingLike & { title: string }>(bookings: B[], date: string, names: (string | null | undefined)[]): BookingEvent<B> | undefined {
  return bookingEventsOn(bookings, date).find((e) => reservedFor([e.booking], names));
}

/** 늦지 않으려면 맞춰야 할 시각 — 일정에 적은 시각보다 예약이 이르면 예약 (09:00 일정·08:30 예약 → 08:30). 이미 지난 예약(after 앞)은 빼고 */
export function dueTime(start: string | null, booked: string | undefined, after = ""): string | null {
  if (!booked || booked < after) return start;
  return !start || booked < start ? booked : start;
}

export function isMovingDay(events: { booking: { kind: string }; label: string }[]): boolean {
  const stay = (l: string) => events.some((e) => e.booking.kind === "stay" && e.label === l);
  return stay("체크아웃") && stay("체크인");
}

// 이미 끝난 예약인지 (종료 시각, 없으면 시작 시각 기준). 벽시계 시각은 여행지 시간대의 현재
// 벽시계와 비교, 예전 데이터(localTime=false)는 실제 시각끼리 비교.
export function isBookingPast(b: BookingLike, tripTimeZone: string, now: Date = new Date()): boolean {
  const ref = b.endAt ?? b.startAt;
  if (!b.localTime) return new Date(ref).getTime() < now.getTime();
  const nowWall = wallClockNow(tripTimeZone, now);
  if (!nowWall) return false;
  return bookingIsoToInput(ref, true) < nowWall;
}

// 여행지 시간대의 현재 벽시계 "YYYY-MM-DDTHH:mm" (잘못된 시간대면 null)
export function wallClockNow(timeZone: string, now: Date): string | null {
  try {
    const parts = dateFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(now);
    const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
  } catch {
    return null;
  }
}

// 시작까지 남은 분 (지났으면 null). 벽시계 시각은 여행지 시간대 기준으로 계산 — 출발지가 다른
// 시간대인 항공편은 몇 시간 어긋날 수 있어 표시는 "약" 으로.
export function minutesUntilStart(b: BookingLike, tripTimeZone: string, now: Date = new Date()): number | null {
  let diff: number;
  if (!b.localTime) {
    diff = (new Date(b.startAt).getTime() - now.getTime()) / 60_000;
  } else {
    const nowWall = wallClockNow(tripTimeZone, now);
    if (!nowWall) return null;
    diff = (Date.parse(`${bookingIsoToInput(b.startAt, true)}:00Z`) - Date.parse(`${nowWall}:00Z`)) / 60_000;
  }
  return diff > 0 ? Math.round(diff) : null;
}

export function formatCountdown(min: number): string {
  if (min < 60) return `${min}분`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간${min % 60 ? ` ${min % 60}분` : ""}`;
  const d = Math.floor(h / 24);
  // 일주일 넘게 남았으면 시간은 군더더기 ("93일 23시간")
  // (반올림 — Today 의 '여행 시작까지 94일'과 같은 숫자가 되게)
  if (d >= 7) return `${Math.round(min / 1440)}일`;
  return `${d}일${h % 24 ? ` ${h % 24}시간` : ""}`;
}

/** 여행지 시간대의 지금 '시' (0–23) — 저녁 알림·아침 카드처럼 시각대로 보여 줄 때 (기기 시간대 X) */
export function tripHour(timeZone: string, now: Date): number {
  const wall = wallClockNow(timeZone, now);
  return wall ? Number(wall.slice(11, 13)) : now.getHours();
}

// 메모에 적은 "무료 취소 12/2 23:59까지" · "3월 10일까지 무료 취소" → 마감 날짜(YYYY-MM-DD).
// 연도는 안 적으니 예약 시작일 이전의 가장 가까운 그 날짜로.
export function freeCancelUntil(notes: string | null | undefined, startDate: string): string | null {
  const m = notes?.match(
    /무료\s*취소(?!\s*불가)[^\d\n]{0,6}(?:20\d{2}\s*[-/.년]\s*)?(\d{1,2})\s*[-/.월]\s*(\d{1,2})|(\d{1,2})\s*[/.월]\s*(\d{1,2})일?\s*(?:\d{1,2}:\d{2}\s*)?까지\s*무료\s*취소/,
  );
  if (!m) return null;
  const mo = Number(m[1] ?? m[3]);
  const d = Number(m[2] ?? m[4]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const md = `${pad(mo)}-${pad(d)}`;
  const y = Number(startDate.slice(0, 4));
  return `${md <= startDate.slice(5, 10) ? y : y - 1}-${md}`;
}

// 마감이 아직 안 지났으면 며칠 남았는지 (오늘 = 0), 지났거나 안 적혔으면 null
export function freeCancelDaysLeft(b: BookingLike & { notes?: string | null }, today: string): { date: string; left: number } | null {
  const date = freeCancelUntil(b.notes, bookingIsoToInput(b.startAt, b.localTime).slice(0, 10));
  if (!date || date < today) return null;
  return { date, left: Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000) };
}

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** 90분 안에 있는 숙소 말고 다른 예약 — 그 전에 갈 시각 적은 일정이 있으면 없음(undefined). wall: 여행지 지금 "HH:MM" */
export function bookingSoon<E extends { booking: { kind: string }; time: string }>(
  events: E[],
  wall: string,
  items: { startTime: string | null; visitedAt: unknown }[],
): E | undefined {
  const now = mins(wall);
  return events.find((e) => {
    const at = mins(e.time);
    return (
      e.booking.kind !== "stay" &&
      at >= now &&
      at - now <= 90 &&
      !items.some((it) => !it.visitedAt && it.startTime && mins(it.startTime) >= now && mins(it.startTime) < at)
    );
  });
}
