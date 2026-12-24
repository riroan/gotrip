"use client";

// 날짜 미정으로 모아 둔 곳을 빈 날에 한 번에 나눠 넣기 — 가까운 곳끼리 묶어서.
// 넣기 전에 어느 날 무엇이 들어가는지 보여 주고, 빼고 싶은 곳은 눌러서 뺌.
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { DraggableSheet, chipClass } from "@/components/ui";
import { WeatherIcon } from "@/components/weather-icon";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { bookingEventsOn, bookingIsoToInput, isMovingDay, reservedFor } from "@/lib/booking-time";
import { areasIn, inAreas } from "@/lib/areas";
import { withinReach } from "@/lib/day-hops";
import { keepFree, themePark } from "@/lib/day-title";
import { formatKm } from "@/lib/geo";
import { kindOf } from "@/lib/pick-now";
import { placeLabel } from "@/lib/place-label";
import { routeLengthKm } from "@/lib/route-order";
import { spreadPlaces } from "@/lib/spread";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { isIndoor, isOutdoor, isSunny, isWet, type DayWeather } from "@/lib/weather";
import { museumMaybeClosed, noHoursThatDay } from "@/lib/weekday-notes";
import { shutOn } from "@/lib/year-end";

export type Assignment = { placeId: number; dayId: number; startTime: string | null };

type Props = {
  trip: TripDetail;
  places: TripDetail["places"];
  /** 이 날부터 (여행 중이면 내일) */
  from: number;
  weather: Record<string, DayWeather>;
  onApply: (list: Assignment[]) => void;
};

export function SpreadSheet({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      title="빈 날에 나눠 넣기"
      description="가까운 곳끼리 묶어 줘. 빼고 싶은 곳은 눌러서 빼"
    >
      {/* 열 때마다 새로 계산 */}
      <SpreadBody {...props} onDone={() => onOpenChange(false)} />
    </DraggableSheet>
  );
}

function SpreadBody({ trip, places, from, weather, onApply, onDone }: Props & { onDone: () => void }) {
  const [off, setOff] = useState<Set<number>>(new Set());
  // 한 달 살기는 하루 두 곳쯤으로 띄엄띄엄, 짧은 여행은 세 곳까지 앞에서부터
  const long = trip.days.length >= 14;
  const [max, setMax] = useState(long ? 2 : 3);
  const { plan, left, timeOf } = useMemo(() => {
    const byId = new Map(trip.places.map((p) => [p.id, p]));
    const titles = new Map(trip.days.map((d) => [d.date.slice(0, 10), d.title]));
    const japan = trip.timezone === "Asia/Tokyo";
    // 이 장소의 식당·체험 예약 — 날과 시각이 이미 정해져 있음
    const bookedAt = (p: TripDetail["places"][number]) => {
      // 이미 지난 예약은 못 갔거나 다녀온 것 — 그 시각을 다른 날에 붙이지 않게
      const first = trip.days[from]?.date.slice(0, 10) ?? "";
      return (
        trip.bookings
          .filter((b) => b.kind === "activity" && reservedFor([b], [p.name, p.alias]))
          .map((b) => bookingIsoToInput(b.startAt, b.localTime))
          .filter((at) => at.slice(0, 10) >= first)
          .sort()[0] ?? null
      );
    };
    // 오늘 밤 예약해 둔 곳은 다른 날에 안 넣음
    const tonight = from > 0 && trip.days[from - 1] ? bookingEventsOn(trip.bookings, trip.days[from - 1].date.slice(0, 10)).map((e) => e.booking) : [];
    const r = spreadPlaces(
      places.filter((p) => !reservedFor(tonight, [p.name, p.alias])),
      trip.days.map((d, i) => {
        const iso = d.date.slice(0, 10);
        const events = bookingEventsOn(trip.bookings, iso);
        return {
          iso,
          // 숙소·빨래·마트만 있는 날은 빈 날과 같음
          places: d.items.map((it) => byId.get(it.placeId)).filter((p) => p != null && kindOf(p) != null) as TripDetail["places"],
          // 비행기 타는 날·숙소 옮기는 날·쉬기로 한 날·당일치기 날은 비워 둠
          // 지난 날엔 동네 이름이 맞아도 안 넣음
          areas: i < from ? [] : areasIn(d.title),
          skip:
            i < from ||
            // 긴 여행의 도착한 날·떠나는 날은 비워 둠 (항공권을 아직 안 넣었어도)
            (long && (i === 0 || i === trip.days.length - 1)) ||
            keepFree(d.title) || d.items.some((it) => [byId.get(it.placeId)?.name, byId.get(it.placeId)?.alias].some(themePark)) || isMovingDay(events) || events.some((e) => e.booking.kind === "flight"),
        };
      }),
      {
        max,
        even: long,
        // 이름에 적은 당일치기 곳(닛코 등)은 숙소에서 멀어도 됨
        fits: (p, iso) => (inAreas(p, areasIn(titles.get(iso))) != null || withinReach(trip, p, iso)) && !shutOn(p, iso) && !noHoursThatDay(p.notes, iso) && !(japan && museumMaybeClosed(p, iso)),
        score: (p, iso) => {
          const w = weather[iso];
          // '미술관·박물관' 이라 적은 날엔 전시만, 그 밖의 이름이 있는 날은 이름 없는 날보다 나중에
          const title = titles.get(iso);
          if (title) return /미술관|박물관|전시/.test(title) && isIndoor(p) ? 5 : -5;
          if (isOutdoor(p)) return isWet(w) ? -2 : isSunny(w) ? 1 : 0;
          return isIndoor(p) && isWet(w) ? 1 : 0;
        },
        fixed: (p) => {
          const at = bookedAt(p);
          const i = at ? trip.days.findIndex((d) => d.date.slice(0, 10) === at.slice(0, 10)) : -1;
          return i >= from ? i : null;
        },
      },
    );
    return { ...r, timeOf: (p: TripDetail["places"][number], iso: string) => {
        const at = bookedAt(p);
        return at?.slice(0, 10) === iso ? at.slice(11, 16) : null;
      } };
  }, [trip, places, from, weather, max, long]);

  const list: Assignment[] = [...plan].flatMap(([i, ps]) =>
    ps.filter((p) => !off.has(p.id)).map((p) => ({ placeId: p.id, dayId: trip.days[i].id, startTime: timeOf(p, trip.days[i].date.slice(0, 10)) })),
  );
  if (plan.size === 0) {
    return (
      <p className="py-8 text-center text-body-s text-[var(--color-text-3)]">
        {places.every((p) => p.lat == null)
          ? "위치가 없는 장소라 어느 날이 가까운지 몰라. 장소를 눌러 구글 지도 링크를 붙여넣거나, 날짜를 골라 하나씩 넣어 줘"
          : "넣을 만한 날을 못 찾았어. 빈 날이 없거나, 묵는 곳에서 멀어"}
      </p>
    );
  }
  return (
    <>
      <div role="group" aria-label="하루에 몇 곳까지" className="mt-3 flex items-center gap-2">
        <span className="text-caption text-[var(--color-text-2)]">하루</span>
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" aria-pressed={max === n} onClick={() => setMax(n)} className={chipClass(max === n)}>
            {n}곳까지
          </button>
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {[...plan].map(([i, ps]) => {
          const d = trip.days[i];
          const w = weather[d.date.slice(0, 10)];
          const km = routeLengthKm(ps, (p) => p);
          return (
            <li key={d.id} className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] px-3 pt-2.5 pb-1">
              <div className="flex items-center gap-2 text-micro text-[var(--color-text-3)]">
                <span className="font-mono font-bold text-[var(--color-cyan)]">DAY {i + 1}</span>
                <span className="text-caption text-[var(--color-text)] whitespace-nowrap">{formatDayMarker(d.date)}</span>
                {d.title && <span className="min-w-0 truncate text-caption">{d.title}</span>}
                {w && (
                  <span className="tabular-nums">
                    <WeatherIcon label={w.label} /> {w.max}°/{w.min}°
                  </span>
                )}
                <span className="ml-auto tabular-nums">
                  {d.items.length > 0 ? `이미 ${d.items.length}곳` : ps.length > 1 ? `서로 ${formatKm(km)}` : ""}
                </span>
              </div>
              <ul>
                {ps.map((p) => {
                  const on = !off.has(p.id);
                  const time = timeOf(p, d.date.slice(0, 10));
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setOff((s) => {
                            const n = new Set(s);
                            if (!n.delete(p.id)) n.add(p.id);
                            return n;
                          })
                        }
                        className="pressable w-full min-h-11 flex items-center gap-2.5 text-left"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "shrink-0 w-5 h-5 rounded-full border grid place-items-center",
                            on ? "bg-[var(--color-cyan)] border-[var(--color-cyan)] text-[var(--color-app)]" : "border-[var(--color-line-2)]",
                          )}
                        >
                          {on && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className={cn("flex-1 min-w-0 truncate text-body-s", !on && "text-[var(--color-text-4)] line-through")}>{placeLabel(p)}</span>
                        {time && <span className="shrink-0 text-micro text-[var(--color-cyan)] tabular-nums">예약 {time}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
      {left.length > 0 && (
        <p className="mt-3 text-caption text-[var(--color-text-3)]">
          날짜 미정으로 남는 곳 {left.length} — {left.map(placeLabel).join(" · ")}
        </p>
      )}
      <div className="sheet-footer z-10 -mx-5 px-5 mt-3 pt-2 bg-[var(--color-overlay)]">
        <button
          type="button"
          disabled={list.length === 0}
          onClick={() => {
            onDone();
            onApply(list);
          }}
          className="pressable w-full h-12 rounded-[var(--radius-md)] bg-[var(--color-cyan)] text-[var(--color-app)] font-semibold disabled:opacity-40"
        >
          {list.length > 0 ? `${list.length}곳을 ${new Set(list.map((x) => x.dayId)).size}일에 넣기` : "0곳 넣기"}
        </button>
      </div>
    </>
  );
}
