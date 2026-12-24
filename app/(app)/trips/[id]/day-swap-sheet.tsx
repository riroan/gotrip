"use client";

// 이 날 일정을 다른 날과 통째로 맞바꾸기 — 빈 날을 고르면 그대로 옮기는 셈.
// 비·컨디션·동행 사정으로 하루를 통째로 옮길 때 장소를 하나씩 끌지 않게.
import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { DraggableSheet } from "@/components/ui";
import { WeatherIcon } from "@/components/weather-icon";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { bookingEventsOn } from "@/lib/booking-time";
import { placeLabel } from "@/lib/place-label";
import { formatDayMarker } from "@/lib/trip-helpers";
import { closedOn } from "@/lib/weekday-notes";
import type { DayWeather } from "@/lib/weather";

export function DaySwapSheet({
  dayId,
  onOpenChange,
  days,
  from,
  placeById,
  weather,
  bookings,
  fits,
  onSwap,
}: {
  /** null = 닫힘 */
  dayId: number | null;
  onOpenChange: (v: boolean) => void;
  days: TripDetail["days"];
  /** 여행 중이면 오늘부터만 */
  from: number;
  placeById: Map<number, TripDetail["places"][number]>;
  weather: Record<string, DayWeather>;
  bookings: TripDetail["bookings"];
  /** 그날 밤 숙소에서 갈 만한 거리인지 — 다른 도시로 옮긴 날 알리기 */
  fits: (placeId: number, iso: string) => boolean;
  onSwap: (aId: number, bId: number) => void;
}) {
  const srcIdx = days.findIndex((d) => d.id === dayId);
  const src = days[srcIdx];
  const names = (d: TripDetail["days"][number]) =>
    d.items
      .map((it) => placeById.get(it.placeId))
      .filter((p) => p != null)
      .map(placeLabel)
      .join(" · ");
  return (
    <DraggableSheet
      open={!!src}
      onOpenChange={onOpenChange}
      title={src ? `Day ${srcIdx + 1} 일정, 어느 날로?` : ""}
      description={src ? [formatDayMarker(src.date), src.title, names(src)].filter(Boolean).join(" · ") : undefined}
    >
      <ul className="mt-3 flex flex-col gap-1.5">
        {src &&
          days.map((d, i) => {
            // 다녀온 곳이 있는 날은 바꾸면 방문 기록이 엉뚱한 날로 감
            if (i < from || d.id === src.id || d.items.some((it) => it.visitedAt)) return null;
            const iso = d.date.slice(0, 10);
            const w = weather[iso];
            const shut = src.items.map((it) => placeById.get(it.placeId)).filter((p) => p && closedOn(p.notes, iso));
            const booked = bookingEventsOn(bookings, iso).filter((e) => e.booking.kind !== "stay");
            const away = src.items.some((it) => fits(it.placeId, src.date.slice(0, 10)) && !fits(it.placeId, iso));
            const empty = d.items.length === 0 && !d.title;
            const Icon = empty ? ArrowRight : ArrowLeftRight;
            return (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onSwap(src.id, d.id);
                  }}
                  className="pressable w-full text-left flex items-center gap-3 px-3 py-2.5 min-h-12 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)]"
                >
                  <span className="shrink-0 w-[4.75rem]">
                    <span className="block font-mono text-micro font-bold text-[var(--color-cyan)]">DAY {i + 1}</span>
                    <span className="block text-caption whitespace-nowrap">{formatDayMarker(d.date)}</span>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className={empty ? "block text-caption text-[var(--color-text-3)]" : "block truncate text-caption"}>
                      {empty ? "비어 있음 — 그대로 옮기기" : [d.title, names(d)].filter(Boolean).join(" · ")}
                    </span>
                    {(w || shut.length > 0) && (
                      <span className="block truncate text-micro text-[var(--color-text-3)]">
                        {w && (
                          <>
                            <WeatherIcon label={w.label} /> {w.max}°/{w.min}°
                          </>
                        )}
                        {w && shut.length > 0 && " · "}
                        {shut.length > 0 && (
                          <span className="font-semibold text-[var(--color-danger)]">{placeLabel(shut[0]!)} 휴무</span>
                        )}
                      </span>
                    )}
                    {(away || booked.length > 0) && (
                      <span className="block truncate text-micro text-[var(--color-warn)]">
                        {[away && "숙소가 다른 도시", booked[0] && `예약 ${booked[0].time} ${booked[0].booking.title}`].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                  <Icon aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
                </button>
              </li>
            );
          })}
      </ul>
    </DraggableSheet>
  );
}
