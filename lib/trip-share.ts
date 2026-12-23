// 여행 일정을 텍스트로 — 카카오톡 등으로 동행에게 보내기용 (iOS 공유 시트).
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { formatDayMarker } from "@/lib/trip-helpers";
import { placeLabel } from "@/lib/place-label";

export function tripToText(trip: TripDetail): string {
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const lines: string[] = [
    `${trip.title} (${formatDayMarker(trip.startDate)} – ${formatDayMarker(trip.endDate)})`,
  ];
  trip.days.forEach((d, i) => {
    if (d.items.length === 0 && !d.title) return;
    lines.push("", `[Day ${i + 1} · ${formatDayMarker(d.date)}]${d.title ? ` ${d.title}` : ""}`);
    for (const it of d.items) {
      const p = placeById.get(it.placeId);
      if (!p) continue;
      const time = it.startTime ? `${it.startTime} ` : "· ";
      lines.push(`${time}${placeLabel(p)}`);
    }
  });
  return lines.join("\n");
}
