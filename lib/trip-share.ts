// 여행 일정을 텍스트로 — 카카오톡 등으로 동행에게 보내기용 (iOS 공유 시트).
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { bookingEventsOn } from "@/lib/booking-time";
import { formatDayMarker } from "@/lib/trip-helpers";
import { placeLabel } from "@/lib/place-label";

export function tripToText(trip: TripDetail): string {
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const lines: string[] = [
    `${trip.title} (${formatDayMarker(trip.startDate)} – ${formatDayMarker(trip.endDate)})`,
  ];
  trip.days.forEach((d, i) => {
    const events = bookingEventsOn(trip.bookings, d.date.slice(0, 10));
    if (d.items.length === 0 && !d.title && events.length === 0) return;
    lines.push("", `[Day ${i + 1} · ${formatDayMarker(d.date)}]${d.title ? ` ${d.title}` : ""}`);
    // 비행기·체크인도 — 예약번호는 빼고 (받는 사람이 여럿일 수 있음)
    for (const e of events) lines.push(`${e.time} [${e.label}] ${e.booking.title}`);
    for (const it of d.items) {
      const p = placeById.get(it.placeId);
      if (!p || events.some((e) => e.booking.kind === "stay" && e.booking.title === p.name)) continue; // 체크인 줄에 나온 숙소
      const time = it.startTime ? `${it.startTime} ` : "· ";
      lines.push(`${time}${placeLabel(p)}`);
    }
  });
  return lines.join("\n");
}
