"use client";

// 한 달 큰 그림 — 날마다 한 줄 이름만 먼저 ("가마쿠라 당일치기"·"쉬는 날"). 장소는 나중에.
// 하루 이름 하나를 고칠 때도 같은 시트 — 앞뒤 날이 보여야 겹치지 않게 정함.
import { useEffect, useRef, useState } from "react";
import { DraggableSheet, chipClass } from "@/components/ui";
import { useUpdateDayTitle, type TripDetail } from "@/lib/hooks/use-trip-data";
import { busyAreas } from "@/lib/areas";
import { bookingEventsOn } from "@/lib/booking-time";
import { stayHomeOn } from "@/lib/day-hops";
import { cityOf, DAY_TITLE_MAX, dayTripsFrom, titleIdeas, tripHint } from "@/lib/day-title";
import { haptic } from "@/lib/haptic";
import { holidayOn } from "@/lib/holidays";
import { placeLabel } from "@/lib/place-label";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";

/** dayId 가 있으면 그날 칸에 바로 커서 */
export type OutlineOpen = { dayId: number | null } | null;

export function OutlineSheet({ trip, open, onClose, from }: { trip: TripDetail; open: OutlineOpen; onClose: () => void; from: number }) {
  return (
    <DraggableSheet
      open={!!open}
      onOpenChange={(v) => {
        if (v) return;
        // 쓰던 칸 저장 (blur 에서 저장)
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        onClose();
      }}
      title="하루 이름 붙이기"
      srDescription="날마다 뭘 할지 한 줄로 적기. 장소는 나중에 정해도 됨"
    >
      <Body trip={trip} startId={open?.dayId ?? null} from={from} />
    </DraggableSheet>
  );
}

function Body({ trip, startId, from }: { trip: TripDetail; startId: number | null; from: number }) {
  const save = useUpdateDayTitle(trip.id);
  const days = trip.days.slice(from);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  // 아래 칩이 들어갈 날 — 고른 날, 없으면 아직 빈 첫날
  const [active, setActive] = useState<number | null>(startId ?? days.find((d) => !d.title && d.items.length === 0)?.id ?? days[0]?.id ?? null);
  const inputs = useRef(new Map<number, HTMLInputElement | null>());
  const placeById = new Map(trip.places.map((p) => [p.id, p]));
  const valueOf = (d: TripDetail["days"][number]) => drafts[d.id] ?? d.title ?? "";
  const activeDay = days.find((d) => d.id === active);
  const tripsOn = (iso: string) => dayTripsFrom(cityOf(stayHomeOn(trip, iso)), trip.title, trip.timezone);
  // 날짜 미정으로 모아 둔 곳이 있는 동네 — "우에노 쪽" 이라고 적어 두면 '빈 날에 나눠 넣기' 가 그날에 모음
  const assigned = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
  const areas = busyAreas(trip.places.filter((p) => !assigned.has(p.id) && p.category !== "stay")).map((a) => a.name);
  const ideas = titleIdeas(activeDay ? tripsOn(activeDay.date.slice(0, 10)) : [], areas);
  const named = days.filter((d) => valueOf(d).trim() || d.items.length > 0).length;

  useEffect(() => {
    if (startId == null) return;
    const t = window.setTimeout(() => {
      const el = inputs.current.get(startId);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(t);
  }, [startId]);

  function commit(d: TripDetail["days"][number], raw: string) {
    const title = raw.trim().slice(0, DAY_TITLE_MAX) || null;
    if (title !== (d.title ?? null)) save.mutate({ id: d.id, title });
  }

  return (
    <>
      <div className="sticky top-0 z-10 -mx-5 px-5 pt-2 pb-2.5 bg-[var(--color-overlay)] border-b border-[var(--color-line)]">
        <p className="mb-2 text-caption text-[var(--color-text-3)]">
          장소는 나중에 — 큰 그림만 한 줄씩. <span className="whitespace-nowrap tabular-nums">{days.length}일 중 {named}일 정함</span>
        </p>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hidden -mx-5 px-5" role="group" aria-label={activeDay ? `${formatDayMarker(activeDay.date)} 에 넣을 이름` : "이름 고르기"}>
          {ideas.map((x) => {
            const on = !!activeDay && valueOf(activeDay) === x;
            return (
              <button
                key={x}
                type="button"
                aria-pressed={on}
                disabled={!activeDay}
                // 쓰던 칸의 키보드가 내려가지 않게
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (!activeDay) return;
                  haptic();
                  const next = on ? "" : x;
                  setDrafts((v) => ({ ...v, [activeDay.id]: next }));
                  commit(activeDay, next);
                }}
                className={cn(chipClass(on), "shrink-0 whitespace-nowrap")}
              >
                {x}
              </button>
            );
          })}
        </div>
      </div>
      <ul className="pb-4">
        {days.map((d, i) => {
          const iso = d.date.slice(0, 10);
          const wd = new Date(d.date).getUTCDay();
          const holiday = holidayOn(trip.timezone, iso);
          const value = valueOf(d);
          const hint = tripHint(value, tripsOn(iso));
          const has = [
            ...bookingEventsOn(trip.bookings, iso).map((e) => `${e.label} ${e.booking.title}`),
            ...d.items.map((it) => placeById.get(it.placeId)).filter((p) => p != null).map(placeLabel),
          ].join(" · ");
          return (
            <li
              key={d.id}
              className={cn(
                "relative flex items-start gap-2 -mx-5 px-5 border-b border-[var(--color-line)]",
                d.id === active && "bg-[color-mix(in_oklab,var(--color-cyan)_8%,transparent)]",
              )}
            >
              {/* 날짜를 누르면 키보드 없이 그날만 고르기 — 위 칩으로 채울 때 */}
              <button
                type="button"
                onClick={() => setActive(d.id)}
                aria-label={`${formatDayMarker(d.date)} 고르기`}
                aria-pressed={d.id === active}
                className="shrink-0 w-[3.75rem] h-12 text-left text-caption tabular-nums whitespace-nowrap"
              >
                <span
                  className={cn(
                    holiday?.kind === "holiday" || wd === 0 ? "text-[var(--color-danger)]" : wd === 6 ? "text-[var(--color-living)]" : "text-[var(--color-text-2)]",
                  )}
                >
                  {formatDayMarker(d.date)}
                </span>
              </button>
              <span className="flex-1 min-w-0">
                <input
                  ref={(el) => {
                    inputs.current.set(d.id, el);
                  }}
                  value={value}
                  maxLength={DAY_TITLE_MAX}
                  onChange={(e) => setDrafts((v) => ({ ...v, [d.id]: e.target.value }))}
                  onFocus={() => setActive(d.id)}
                  onBlur={(e) => commit(d, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    const next = days[i + 1] && inputs.current.get(days[i + 1].id);
                    if (next) next.focus();
                    else e.currentTarget.blur();
                  }}
                  enterKeyHint={i < days.length - 1 ? "next" : "done"}
                  autoComplete="off"
                  aria-label={`${formatDayMarker(d.date)} 이름`}
                  // 이름이 없으면 그날 있는 것을 흐리게, 빈 날은 고른 칸에만 — 서른 줄에 "비어 있음" 이 늘어서면 적은 날이 안 보임
                  placeholder={has || (d.id === active ? "뭐 하는 날?" : undefined)}
                  className="w-full h-12 bg-transparent text-body focus-visible:![box-shadow:none] placeholder:text-[var(--color-text-4)]"
                />
                {(hint || holiday || (has && value)) && (
                  <span className="block -mt-2 pb-2.5 text-micro text-[var(--color-text-3)]">
                    {holiday && <span className={cn("block", holiday.kind === "holiday" ? "text-[var(--color-danger)]" : "text-[var(--color-amber)]")}>{holiday.name}</span>}
                    {hint && <span className="block text-[var(--color-cyan)]">{hint}</span>}
                    {has && value && <span className="block truncate">{has}</span>}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
