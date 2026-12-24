"use client";

// 대표 명소 고르기 — 새 여행에서 가고 싶은 곳을 빨리 모으기. 누르면 '날짜 미정' 에 담김.
// 하루 이름에 동네를 적은 날("하코네 당일치기")에서 열면 그 동네 것만, 누르면 바로 그날에.
import { useRef, useState } from "react";
import { Check, Plus, Route, TrainFront } from "lucide-react";
import { Button, DraggableSheet, chipClass } from "@/components/ui";
import { useCreatePlace, useDeletePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { areasIn } from "@/lib/areas";
import { citySpots, hasSpot, spotCitiesFor, spotNotes, spotsIn, type CitySpot, type SpotTheme } from "@/lib/city-spots";
import { courseFor, detourOn } from "@/lib/day-courses";
import { stayHomeOn } from "@/lib/day-hops";
import { cityOf, dayTripsFrom, tripHint } from "@/lib/day-title";
import { useToast } from "@/lib/toast";
import { formatKm, haversineKm } from "@/lib/geo";
import { haptic } from "@/lib/haptic";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { shutYearEnd } from "@/lib/year-end";
import { closedOn } from "@/lib/weekday-notes";

type Assign = (list: { placeId: number; dayId: number; startTime: string | null }[], quiet?: boolean) => (() => Promise<void>) | undefined;

export function CitySpotsSheet({ trip, open, onClose, onAssign }: { trip: TripDetail; open: { dayId: number | null } | null; onClose: () => void; onAssign: Assign }) {
  const day = trip.days.find((d) => d.id === open?.dayId);
  return (
    <DraggableSheet
      open={!!open}
      onOpenChange={(v) => !v && onClose()}
      title={day ? `${formatDayMarker(day.date)} — ${day.title ?? ""}` : "대표 명소에서 고르기"}
      srDescription={day ? "누르면 이 날에 담김" : "누르면 날짜 미정에 담김"}
    >
      {day ? <DayBody trip={trip} day={day} onAssign={onAssign} onDone={onClose} /> : <Body trip={trip} />}
    </DraggableSheet>
  );
}

type Day = TripDetail["days"][number];

function DayBody({ trip, day, onAssign, onDone }: { trip: TripDetail; day: Day; onAssign: Assign; onDone: () => void }) {
  return (
    <>
      <CourseCard trip={trip} day={day} onAssign={onAssign} onDone={onDone} />
      <p className="pt-2.5 text-caption text-[var(--color-text-3)]">누르면 이 날에 담겨</p>
      <SpotList trip={trip} list={spotsIn(areasIn(day.title))} day={day} onAssign={onAssign} />
    </>
  );
}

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

function Body({ trip }: { trip: TripDetail }) {
  const stays = trip.places.filter((p) => p.category === "stay" && p.lat != null);
  // 여는 순간의 순서로 고정 — 담을 때마다 도시 칩이 움직이지 않게
  const [cities] = useState(() => spotCitiesFor(trip.title, stays.length ? stays : trip.places));
  const [city, setCity] = useState(cities[0]);
  const [theme, setTheme] = useState<SpotTheme | null>(null);
  const all = citySpots(city);
  const themes = [...new Set(all.map((s) => s.theme))];
  const list = theme ? all.filter((s) => s.theme === theme) : all;
  const added = all.filter((s) => hasSpot(s, trip.places)).length;
  return (
    <>
      <div className="sticky top-0 z-10 -mx-5 px-5 pt-2 pb-2.5 bg-[var(--color-overlay)] border-b border-[var(--color-line)] flex flex-col gap-2">
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hidden -mx-5 px-5" role="group" aria-label="도시">
          {cities.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === city}
              onClick={() => {
                setCity(c);
                setTheme(null);
              }}
              className={cn(chipClass(c === city), "shrink-0")}
            >
              {c}
            </button>
          ))}
        </div>
        {/* 근교처럼 몇 곳 안 되면 종류로 거를 필요 없음 */}
        {all.length > 6 && <div className="flex gap-1.5 overflow-x-auto scrollbar-hidden -mx-5 px-5" role="group" aria-label="종류">
          {[null, ...themes].map((t) => (
            <button key={t ?? "all"} type="button" aria-pressed={t === theme} onClick={() => setTheme(t)} className={cn(chipClass(t === theme), "shrink-0")}>
              {t ?? "전체"}
            </button>
          ))}
        </div>}
      </div>
      <p className="pt-2.5 text-caption text-[var(--color-text-3)] tabular-nums">
        누르면 &lsquo;날짜 미정&rsquo;에 담겨{added > 0 && ` — ${city} ${added}곳 담음`}
      </p>
      <SpotList trip={trip} list={list} />
    </>
  );
}

function SpotList({ trip, list, day, onAssign }: { trip: TripDetail; list: CitySpot[]; day?: Day; onAssign?: Assign }) {
  const create = useCreatePlace(trip.id);
  const tapped = useRef(new Set<string>());
  const stays = trip.places.filter((p) => p.category === "stay" && p.lat != null);
  return (
    <>
      <ul className="pb-6">
        {list.map((s) => {
          const mine = trip.places.find((p) => hasSpot(s, [p]));
          // 하루에 넣을 땐 '담아 둠' 이 아니라 '날에 넣음' 이 ✓ — 날짜 미정이면 눌러서 이 날로
          const on = day && mine ? trip.days.find((d) => d.items.some((it) => it.placeId === mine.id)) : undefined;
          const has = day ? !!on : !!mine;
          // 숙소가 여럿이면 가장 가까운 숙소에서 (다른 도시 숙소면 안 적음)
          const km = Math.min(...stays.map((p) => haversineKm(s, { lat: p.lat!, lng: p.lng! }) ?? Infinity));
          const shut = !!day && (closedOn(spotNotes(s), day.date.slice(0, 10)) || shutYearEnd(s.ja, day.date.slice(0, 10)));
          return (
            <li key={s.name} className="border-b border-[var(--color-line)] last:border-b-0">
              <button
                type="button"
                disabled={has}
                onClick={() => {
                  // 빠르게 두 번 눌러도 한 번만
                  if (tapped.current.has(s.name)) return;
                  tapped.current.add(s.name);
                  haptic();
                  if (day && mine) return void onAssign?.([{ placeId: mine.id, dayId: day.id, startTime: null }], true);
                  create.mutate({ name: s.name, address: s.ja, lat: s.lat, lng: s.lng, category: "sight", notes: spotNotes(s), dayId: day?.id }, { onError: () => tapped.current.delete(s.name) });
                }}
                aria-label={has ? `${s.name} 담음` : `${s.name} ${day ? "이 날에" : "날짜 미정에"} 담기`}
                className="pressable w-full flex items-center gap-3 py-2.5 text-left disabled:cursor-default"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-body-s font-semibold">
                    {s.name} <span className="font-normal text-micro text-[var(--color-text-3)]">{s.ja}</span>
                  </span>
                  <span className="block text-caption text-[var(--color-text-2)]">{s.hint}</span>
                  {shut && <span className="block text-micro font-semibold text-[var(--color-danger)]">이 날 휴무</span>}
                  {on && on.id !== day?.id && <span className="block text-micro text-[var(--color-text-3)]">{formatDayMarker(on.date)}에 넣어 둠</span>}
                  {(s.closed || s.reserve || km < 50) && (
                    <span className="block text-micro text-[var(--color-text-3)] tabular-nums">
                      {[km < 50 && `숙소에서 ${formatKm(km)}`, s.closed && `${s.closed.split(" ")[0]}요일 휴무`].filter(Boolean).join(" · ")}
                      {s.reserve && (
                        <span className="text-[var(--color-amber)]">
                          {(km < 50 || s.closed) && " · "}예약 필요
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "shrink-0 w-8 h-8 rounded-full inline-flex items-center justify-center border",
                    has ? "border-transparent text-[var(--color-ok)]" : "border-[var(--color-cyan)] text-[var(--color-cyan)]",
                  )}
                >
                  {has ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="pb-6 text-micro text-[var(--color-text-3)]">휴무는 정기 휴무만 — 연말연시·임시 휴관은 가기 전에 확인해.</p>
    </>
  );
}
