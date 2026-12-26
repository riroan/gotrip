"use client";

// 빈 날에 걷는 코스 권하기 — 이름만 적은 날이면 그 코스, 아니면 아직 안 간 동네 몇 개. 누르면 순서를 보고 한 번에 넣음.
import { useMemo, useState } from "react";
import { Route } from "lucide-react";
import { DraggableSheet, chipClass } from "@/components/ui";
import { useLayoutMutation, useUpdateDayTitle, type TripDetail } from "@/lib/hooks/use-trip-data";
import { bookingEventsOn, wallClockNow } from "@/lib/booking-time";
import { courseFor, freshCourses, shutOn } from "@/lib/day-courses";
import { stayHomeOn } from "@/lib/day-hops";
import { baseCity, cityOf, dayTripsFrom } from "@/lib/day-title";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { CourseCard } from "./course-card";
import { usePlanActions } from "./plan-view-actions";

const SHOW = 3;

export function CourseSuggest({ trip, dayIdx, word, now, className }: { trip: TripDetail; dayIdx: number; word: "오늘" | "내일"; now?: Date; className?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const placeById = useMemo(() => new Map(trip.places.map((p) => [p.id, p])), [trip.places]);
  const { assignMany } = usePlanActions(trip, placeById, useLayoutMutation(trip.id));
  const setTitle = useUpdateDayTitle(trip.id);
  const day = trip.days[dayIdx];
  const iso = day.date.slice(0, 10);
  // 비행기 타는 날엔 권하지 않음
  if (bookingEventsOn(trip.bookings, iso).some((e) => e.booking.kind === "flight")) return null;
  const own = courseFor(day.title);
  const placed = trip.days.flatMap((d) => d.items.flatMap((it) => placeById.get(it.placeId) ?? []));
  const city = baseCity(cityOf(stayHomeOn(trip, iso)), trip.title, trip.timezone);
  const all = own
    ? [{ title: day.title!, course: own }]
    : freshCourses(city, dayTripsFrom(city, trip.title, trip.timezone).map((t) => t.name), placed, trip.days.map((d) => d.title ?? null));
  // 오늘은 지금 나서도 첫 곳에 한 시간쯤 늦는 것까지만
  const wall = now ? wallClockNow(trip.timezone, now)?.slice(11, 13) : undefined;
  const list = all.filter((x) => !wall || Number(x.course.stops[0].start.slice(0, 2)) + 1 >= Number(wall));
  if (list.length === 0) return null;
  // 날마다 다른 것부터
  const at = list.length > SHOW ? dayIdx % list.length : 0;
  // 연말연시·월요일처럼 쉬는 곳이 반 이상이면 안 권하고, 쉬는 곳이 적은 코스부터
  const shut = (x: (typeof list)[number]) => shutOn(x.title, iso).length;
  const shown = [...list.slice(at), ...list.slice(0, at)]
    .filter((x) => own || shut(x) * 2 < x.course.stops.length)
    .sort((a, b) => shut(a) - shut(b))
    .slice(0, SHOW);
  if (shown.length === 0) return null;
  return (
    <div className={cn("text-micro text-[var(--color-text-3)]", className)}>
      <p>{own ? `${word} 코스 — 순서대로 한 번에` : `비어 있는 ${word}, 이런 코스 어때`}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {shown.map((x) => (
          <button key={x.title} type="button" onClick={() => setOpen(x.title)} className={cn(chipClass(false), "inline-flex items-center gap-1.5")}>
            <Route aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
            {x.course.name}
            {shut(x) > 0 && <span className="text-[var(--color-amber)]">{shut(x)}곳 휴무</span>}
          </button>
        ))}
      </div>
      <DraggableSheet open={open != null} onOpenChange={(v) => !v && setOpen(null)} title={`${formatDayMarker(day.date)} — ${open ?? ""}`} srDescription="코스를 보고 한 번에 넣기">
        {open && (
          <CourseCard
            trip={trip}
            day={{ ...day, title: open }}
            onAssign={assignMany}
            onDone={() => {
              if (!day.title) setTitle.mutate({ id: day.id, title: open });
              setOpen(null);
            }}
            onUndo={day.title ? undefined : () => setTitle.mutate({ id: day.id, title: null })}
          />
        )}
      </DraggableSheet>
    </div>
  );
}
