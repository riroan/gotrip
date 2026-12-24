// 숙소 예약이 없는 밤 — 숙소를 하나라도 넣은 여행에서만 (안 넣는 사람에겐 잔소리가 되므로).
// 밤 = 여행 첫날 ~ 마지막 전날 각각. 숙소 예약 [체크인 날, 체크아웃 날) 에 들면 채워진 밤.
import { bookingIsoToInput } from "@/lib/booking-time";

type B = { kind: string; startAt: string; endAt: string | null; localTime: boolean };

function addDay(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 비어 있는 밤들을 이어진 구간으로: [{ from, to(마지막 밤), nights }] */
export function stayGaps(tripStart: string, tripEnd: string, bookings: B[]): { from: string; to: string; nights: number }[] {
  const day = (iso: string, local: boolean) => bookingIsoToInput(iso, local).slice(0, 10);
  const checkins = bookings.filter((b) => b.kind === "stay").map((b) => day(b.startAt, b.localTime)).sort();
  // 체크아웃을 안 적은 숙소는 다음 숙소에 들어갈 때까지(없으면 끝까지) — 잡아 둔 밤을 '숙소 없음'이라 하지 않게
  const stays = bookings
    .filter((b) => b.kind === "stay")
    .map((b) => {
      const from = day(b.startAt, b.localTime);
      return [from, b.endAt ? day(b.endAt, b.localTime) : (checkins.find((d) => d > from) ?? tripEnd.slice(0, 10))] as const;
    });
  if (stays.length === 0) return [];
  // 야간버스·밤 비행기에서 자는 밤 — 새벽 4시 넘어 내릴 때만 (0시 35분 도착이면 그날 밤 잘 곳이 필요)
  const rides = bookings
    .filter((b) => (b.kind === "transport" || b.kind === "flight") && b.endAt)
    .map((b) => [bookingIsoToInput(b.startAt, b.localTime), bookingIsoToInput(b.endAt!, b.localTime)] as const)
    // 며칠짜리 렌터카·교통 패스는 타고 자는 게 아님
    .filter(([a, b]) => Date.parse(`${b}Z`) - Date.parse(`${a}Z`) < 30 * 3_600_000);
  const start = tripStart.slice(0, 10);
  const end = tripEnd.slice(0, 10);
  const gaps: { from: string; to: string; nights: number }[] = [];
  for (let night = start; night < end; night = addDay(night, 1)) {
    const covered = stays.some(([inD, outD]) => inD <= night && night < outD) || rides.some(([a, b]) => a.slice(0, 10) <= night && `${addDay(night, 1)}T04:00` <= b);
    if (covered) continue;
    const last = gaps.at(-1);
    if (last && addDay(last.to, 1) === night) {
      last.to = night;
      last.nights++;
    } else gaps.push({ from: night, to: night, nights: 1 });
  }
  return gaps;
}

export function hasStayTonight(tripStart: string, tripEnd: string, bookings: B[], today: string): boolean | null {
  const gaps = stayGaps(tripStart, tripEnd, bookings);
  if (bookings.every((b) => b.kind !== "stay")) return null;
  if (today >= tripEnd.slice(0, 10)) return null; // 마지막 날 밤은 귀국
  return !gaps.some((g) => g.from <= today && today <= g.to);
}
