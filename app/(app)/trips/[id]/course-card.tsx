"use client";

// Plan·Today 의 '당일치기 코스' 카드와 명소 시트가 같이 씀
import { Route, TrainFront } from "lucide-react";
import { Button } from "@/components/ui";
import { useCreatePlace, useDeletePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { hasSpot, spotNotes } from "@/lib/city-spots";
import { courseFor, detourOn } from "@/lib/day-courses";
import { stayHomeOn } from "@/lib/day-hops";
import { cityOf, dayTripsFrom, tripHint } from "@/lib/day-title";
import { useToast } from "@/lib/toast";
import { haptic } from "@/lib/haptic";
import { cn } from "@/lib/utils";
import { shutYearEnd } from "@/lib/year-end";
import { closedOn } from "@/lib/weekday-notes";

type Assign = (list: { placeId: number; dayId: number; startTime: string | null }[], quiet?: boolean) => (() => Promise<void>) | undefined;

type Day = TripDetail["days"][number];

// 당일치기 코스 — 순서·시각까지 한 번에. 이미 담아 둔 곳(날짜 미정)은 새로 만들지 않고 이 날로 옮김
export function CourseCard({ trip, day, onAssign, onDone, onUndo }: { trip: TripDetail; day: Day; onAssign: Assign; onDone: () => void; onUndo?: () => void }) {
  const create = useCreatePlace(trip.id);
  const remove = useDeletePlace(trip.id);
  const { show } = useToast();
  const course = courseFor(day.title);
  const detour = course && detourOn(course.name, day.date.slice(0, 10));
  if (!course) return null;
  const iso = day.date.slice(0, 10);
  const dated = new Set(trip.days.flatMap((d) => d.items.map((it) => it.placeId)));
  const rows = course.stops.map(({ spot, start }) => {
    const mine = trip.places.filter((p) => hasSpot(spot, [p]));
    return { spot, start, place: mine[0], placed: mine.some((p) => dated.has(p.id)), shut: closedOn(spotNotes(spot), iso) || shutYearEnd(spot.ja, iso) };
  });
  // 다른 날에 이미 넣은 곳·쉬는 곳은 빼고
  const todo = rows.filter((r) => !r.placed && !r.shut);
  if (rows.every((r) => r.placed)) return null;
  // 묵는 도시에서 가는 법 ("신주쿠에서 로망스카 약 1시간 30분")
  const way = tripHint(course.name, dayTripsFrom(cityOf(stayHomeOn(trip, iso)), trip.title, trip.timezone));
  function add() {
    haptic();
    const have = todo.filter((r) => r.place);
    const undo = onAssign(have.map((r) => ({ placeId: r.place!.id, dayId: day.id, startTime: r.start })), true);
    const made = todo
      .filter((r) => !r.place)
      .map(({ spot: s, start }) =>
        create
          .mutateAsync({ name: s.name, address: s.ja, lat: s.lat, lng: s.lng, category: "sight", notes: spotNotes(s), dayId: day.id, startTime: start })
          .catch(() => null), // 실패 토스트는 훅이 띄움
      );
    show({
      variant: "success",
      title: `${course!.name} 코스 ${todo.length}곳을 넣었어`,
      description: "시각은 대략이야 — 일정에서 고쳐",
      duration: 8000,
      action: {
        label: "되돌리기",
        onClick: async () => {
          onUndo?.();
          await undo?.();
          for (const p of await Promise.all(made)) if (p) remove.mutate(p.id);
        },
      },
    });
    onDone();
  }
  return (
    <section aria-label={`${course.name} 코스`} className="mt-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
      <h3 className="flex items-center gap-2 text-body-s font-semibold">
        <Route aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" /> {course.name} 코스
      </h3>
      {way && (
        <p className="mt-1.5 flex items-start gap-1.5 text-caption leading-relaxed text-[var(--color-text-2)]">
          <TrainFront aria-hidden className="mt-0.5 w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
          {way}
        </p>
      )}
      <p className="mt-1 text-caption leading-relaxed text-[var(--color-text-2)]">{course.how}</p>
      {detour && <p className="mt-1 text-caption leading-relaxed text-[var(--color-amber)]">{detour}</p>}
      <ol className="mt-2">
        {rows.map((r) => (
          <li key={r.spot.name} className={cn("flex items-baseline gap-3 py-1 text-body-s", (r.placed || r.shut) && "text-[var(--color-text-3)]")}>
            <span className="shrink-0 font-mono tabular-nums text-caption text-[var(--color-text-3)]">{r.start}</span>
            <span className="flex-1 min-w-0">{r.spot.name}</span>
            {r.placed ? <span className="shrink-0 text-caption">넣어 둠</span> : r.shut && <span className="shrink-0 text-caption font-semibold text-[var(--color-danger)]">이 날 휴무</span>}
          </li>
        ))}
      </ol>
      {todo.length > 0 && (
        <Button className="mt-2.5 w-full" onClick={add}>
          {todo.length < rows.length ? "남은" : "이 순서로"} {todo.length}곳 넣기
        </Button>
      )}
    </section>
  );
}
