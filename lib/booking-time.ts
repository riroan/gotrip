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
  if (localTime) return new Date(iso).toISOString().slice(0, 16);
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

// Today 탭용 — 특정 날짜(YYYY-MM-DD, 여행 현지)에 일어나는 예약 이벤트.
// 항공: 출발/도착, 숙소: 체크인/체크아웃, 교통: 출발. 시각순 정렬.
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
  transport: ["출발", null],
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
      if (end.slice(0, 10) === date) out.push({ booking: b, label: endLabel, time: end.slice(11, 16) });
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}
