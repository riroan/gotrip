"use client";

// 연말연시(12/29–1/3) 챙기기 — 밤 전철·장보기·휴무처럼 평소와 다른 것과, 그 기간 일정이 문을 여는지 하나씩 확인.
import { Fragment, useState } from "react";
import { Banknote, Bell, CalendarX2, Check, ChevronRight, DoorOpen, ExternalLink, HeartPulse, Plus, ShoppingBag, ShoppingBasket, Sparkles, TrainFront, Trash2, Utensils, Volume2, type LucideIcon } from "lucide-react";
import { DraggableSheet } from "@/components/ui";
import { useCreatePlace, useUpdatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { climateCityOf } from "@/lib/climate";
import { cityOf } from "@/lib/day-title";
import { stayHomeOn } from "@/lib/day-hops";
import { haptic } from "@/lib/haptic";
import { closedMark, eveNight, newYearDays, newYearTips, openSpots, shrinesFor, stockUp, toggleClosedDate, YEAR_PHRASES, YEAR_SIGNS, type OpenSpot, type Shrine, type YearTip } from "@/lib/new-year";
import { placeLabel } from "@/lib/place-label";
import { haversineKm } from "@/lib/geo";
import { tripHour } from "@/lib/booking-time";
import { useNowMinute } from "@/lib/hooks/use-now-minute";
import { speak, useCanSpeak } from "@/lib/speak";
import { useToast } from "@/lib/toast";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";
import { closureRange, yearEndIn, yearEndOf } from "@/lib/year-end";
import { useAssignMany } from "./use-assign-many";

const ICONS: Record<YearTip["key"], LucideIcon> = {
  train: TrainFront,
  shop: ShoppingBasket,
  sale: ShoppingBag,
  food: Utensils,
  cash: Banknote,
  garbage: Trash2,
  health: HeartPulse,
  shrine: Bell,
};

const mapsUrl = (p: TripDetail["places"][number]) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, !p.googlePlaceId && p.address].filter(Boolean).join(" "))}${p.googlePlaceId ? `&query_place_id=${encodeURIComponent(p.googlePlaceId)}` : ""}`;

/** today: 여행지 날짜(YYYY-MM-DD). 연말연시 2주 전부터 1/3 까지만 보임 */
export function NewYearCard({ trip, today, className }: { trip: TripDetail; today: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const now = useNowMinute();
  const days = newYearDays(trip.timezone, trip.days.map((d) => d.date.slice(0, 10))).filter((d) => d >= today);
  if (days.length === 0 || Date.parse(days[0]) - Date.parse(today) > 14 * 86_400_000) return null;
  const visits = visitsOn(trip, days);
  const eve = eveNight(today, cityIn(trip, today));
  const stock = stockUp(today, days, cityIn(trip, today), now ? tripHour(trip.timezone, now) : 0);
  // 큰 마트가 닫기 전이면 아직 못 산 것도
  const toBuy = stock ? trip.checklists.filter((c) => c.category === "buy" && !c.done).length : 0;
  const Lead = eve ? TrainFront : Sparkles;
  const range = days.length > 1 ? `${formatDayMarker(days[0])}–${formatDayMarker(days.at(-1)!)}` : formatDayMarker(days[0]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("pressable w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] text-left", className)}
      >
        <Lead aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-amber)]" />
        <span className="flex-1 min-w-0 text-body-s">
          {eve ? <b>오늘 밤 돌아오는 전철</b> : <><b>연말연시</b>는 평소와 달라</>}
          {eve && <span className="block text-caption text-[var(--color-text-2)]">{eve}</span>}
          {stock && <span className="block text-caption text-[var(--color-text-2)]">{stock}{toBuy > 0 && ` · 살 것 ${toBuy}개 남음`}</span>}
          <span className="block text-micro text-[var(--color-text-3)]">
            {range} · 밤 전철·장보기·휴무{visits.length > 0 && ` · 문 여는지 볼 곳 ${visits.length}곳`}
          </span>
        </span>
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)]" />
      </button>
      <DraggableSheet open={open} onOpenChange={setOpen} title="연말연시 챙기기" description={range}>
        <Body trip={trip} days={days} />
      </DraggableSheet>
    </>
  );
}

const cityIn = (trip: TripDetail, iso: string) => cityOf(stayHomeOn(trip, iso)) ?? climateCityOf(trip);

/** 그 기간에 갈 곳 — 숙소와 이미 다녀온 곳은 빼고 */
function visitsOn(trip: TripDetail, days: string[]) {
  const byId = new Map(trip.places.map((p) => [p.id, p]));
  return trip.days.flatMap((d) => {
    const iso = d.date.slice(0, 10);
    if (!days.includes(iso)) return [];
    return d.items.flatMap((it) => {
      const place = byId.get(it.placeId);
      return place && place.category !== "stay" && !it.visitedAt ? [{ id: it.id, iso, place }] : [];
    });
  });
}

/** 새해에 갈 곳 — 누르면 1/1(여행에 있는 첫 새해 날)에 넣음 */
function NewYearSpots({ trip, list }: { trip: TripDetail; list: (Shrine & { category?: OpenSpot["category"] })[] }) {
  const create = useCreatePlace(trip.id);
  const assign = useAssignMany(trip);
  const { show } = useToast();
  const day = trip.days.find((d) => /-01-0[1-3]$/.test(d.date.slice(0, 10)));
  if (list.length === 0 || !day) return null;
  return (
    <ul className="mt-1.5">
      {list.map((x) => {
        // 구글 검색으로 담아 이름이 달라도 바로 그 자리면 같은 곳
        const saved = trip.places.filter((p) => p.name === x.name || p.name === x.ja || (haversineKm(p, x) ?? 9) < 0.12);
        const has = saved.some((p) => day.items.some((it) => it.placeId === p.id));
        return (
          <li key={x.name} className="py-1 flex items-center gap-3">
            <span className="flex-1 min-w-0">
              <span className="block text-body-s">{x.name}</span>
              <span className="block text-caption text-[var(--color-text-3)]">{x.note}</span>
            </span>
            <button
              type="button"
              disabled={has}
              aria-label={has ? `${x.name} ${formatDayMarker(day.date)}에 넣었어` : `${x.name} ${formatDayMarker(day.date)}에 넣기`}
              onClick={() => {
                haptic();
                // 이미 담아 둔 곳이면 새로 만들지 않고 그날에
                if (saved[0]) {
                  const undo = assign([{ placeId: saved[0].id, dayId: day.id, startTime: null }], true);
                  show({ variant: "success", title: `${formatDayMarker(day.date)}에 넣었어`, description: x.name, action: undo && { label: "되돌리기", onClick: undo } });
                  return;
                }
                create.mutate({ name: x.name, address: x.ja, lat: x.lat, lng: x.lng, category: x.category ?? "sight", notes: x.note, dayId: day.id });
                show({ variant: "success", title: `${formatDayMarker(day.date)}에 넣었어`, description: x.name });
              }}
              className={cn("pressable tap-target shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full", has ? "text-[var(--color-ok)]" : "border border-[var(--color-line-2)] text-[var(--color-cyan)]")}
            >
              {has ? <Check aria-hidden className="w-4 h-4" /> : <Plus aria-hidden className="w-4 h-4" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** 이때만 쓰는 말과 가게 문에 붙는 말 */
function Words() {
  const canSpeak = useCanSpeak();
  return (
    <details className="group mt-3">
      <summary className="pressable min-h-11 flex items-center gap-2 list-none [&::-webkit-details-marker]:hidden text-body font-semibold">
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-90" />
        <span className="min-w-0">
          이때 쓰는 일본어
          <span className="block text-caption font-normal text-[var(--color-text-3)]">언제까지 열어요 · 럭키백 · 새해 인사</span>
        </span>
      </summary>
      <ul className="mt-1 divide-y divide-[var(--color-line)]">
        {YEAR_PHRASES.map((x) => (
          <li key={x.local} className="py-2 flex items-center gap-3">
            <span className="flex-1 min-w-0">
              <span className="block text-caption text-[var(--color-text-2)]">{x.ko}</span>
              <span lang="ja" className="block text-body-s font-semibold">{x.local}</span>
              <span className="block text-micro text-[var(--color-text-3)]">{x.reading}</span>
            </span>
            {canSpeak && (
              <button
                type="button"
                aria-label={`${x.ko} 소리로 듣기`}
                onClick={() => speak(x.local, "ja-JP")}
                className="pressable tap-target shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full border border-[var(--color-line-2)] text-[var(--color-text-2)]"
              >
                <Volume2 aria-hidden className="w-4 h-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <h4 className="mt-2 text-caption font-semibold text-[var(--color-text-3)]">가게 문에 붙은 말</h4>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption">
        {YEAR_SIGNS.map(([ja, ko]) => (
          <Fragment key={ja}>
            <dt lang="ja" className="font-semibold">{ja}</dt>
            <dd className="text-[var(--color-text-2)]">{ko}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}

function Body({ trip, days }: { trip: TripDetail; days: string[] }) {
  const update = useUpdatePlace(trip.id);
  const visits = visitsOn(trip, days);
  const city = cityIn(trip, days[0]);
  const shut = yearEndIn(city, days);
  // 도시를 옮겨 다니면 1/1 에 묵는 곳 기준
  const first = days.find((d) => /-01-0[1-3]$/.test(d));
  const newCity = first ? cityIn(trip, first) : city;
  const openOn = openSpots(days, newCity);
  return (
    <>
      <ul className="mt-2 divide-y divide-[var(--color-line)]">
        {newYearTips(days, city).map((t) => {
          const Icon = ICONS[t.key];
          return (
            <li key={t.key} className="py-3 flex gap-3">
              <Icon aria-hidden className="mt-0.5 w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
              <div className="flex-1 min-w-0">
                <h3 className="text-body-s font-semibold">{t.title}</h3>
                <p className="mt-0.5 text-caption leading-relaxed text-[var(--color-text-2)]">{t.body}</p>
                {t.key === "shrine" && <NewYearSpots trip={trip} list={shrinesFor(days, newCity)} />}
              </div>
            </li>
          );
        })}
        {openOn.length > 0 && (
          <li className="py-3 flex gap-3">
            <DoorOpen aria-hidden className="mt-0.5 w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
            <div className="flex-1 min-w-0">
              <h3 className="text-body-s font-semibold">1/1에도 여는 곳</h3>
              <NewYearSpots trip={trip} list={openOn} />
            </div>
          </li>
        )}
        {shut.length > 0 && (
          <li className="py-3 flex gap-3">
            <CalendarX2 aria-hidden className="mt-0.5 w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
            <div className="flex-1 min-w-0">
              <h3 className="text-body-s font-semibold">쉬는 명소</h3>
              <ul className="mt-0.5 text-caption leading-relaxed text-[var(--color-text-2)]">
                {shut.map((x) => (
                  <li key={x.ja} className="py-0.5 flex gap-3">
                    <span className="flex-1 min-w-0">
                      {x.name}
                      {x.part && ` ${x.part}`}
                      {x.more && <span className="block text-micro text-balance text-[var(--color-text-3)]">{x.more}</span>}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">{closureRange(x)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        )}
      </ul>
      <Words />
      {visits.length > 0 && (
        <section aria-label="문 여는지 볼 곳" className="mt-4">
          <h3 className="text-body font-semibold">문 여는지 볼 곳</h3>
          <p className="mt-0.5 text-caption text-[var(--color-text-3)]">구글 지도에서 그날 영업을 보고, 쉬면 표시해 둬. 일정에 휴무로 떠.</p>
          {days.map((iso) => {
            const rows = visits.filter((v) => v.iso === iso);
            if (rows.length === 0) return null;
            return (
              <div key={iso} className="mt-3">
                <h4 className="text-caption font-mono font-semibold text-[var(--color-text-3)]">{formatDayMarker(iso)}</h4>
                <ul className="mt-1 divide-y divide-[var(--color-line)]">
                  {rows.map(({ id, place }) => {
                    const { closed, own } = closedMark(place.notes, iso);
                    const label = placeLabel(place);
                    const known = closed ? null : yearEndOf(place, iso);
                    return (
                      <li key={id} className="py-1.5 flex items-center gap-2">
                        <a
                          href={mapsUrl(place)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${label} 구글 지도에서 영업 확인`}
                          className="pressable flex-1 min-w-0 min-h-10 flex items-center gap-1.5 text-body-s"
                        >
                          <span className={cn("min-w-0 line-clamp-2", closed && "text-[var(--color-text-3)] line-through")}>
                            {label}
                            {known && (
                              <span className="block text-micro text-[var(--color-danger)]">
                                {known.part ? `${known.part}${(known.part.charCodeAt(known.part.length - 1) - 0xac00) % 28 ? "은" : "는"} ` : ""}
                                {closureRange(known)} 쉬어
                              </span>
                            )}
                          </span>
                          <ExternalLink aria-hidden className="w-3.5 h-3.5 shrink-0 text-[var(--color-text-3)]" />
                        </a>
                        {closed && !own ? (
                          <span className="shrink-0 px-2 text-caption font-semibold text-[var(--color-danger)]">쉬는 날</span>
                        ) : (
                          <button
                            type="button"
                            aria-pressed={own}
                            aria-label={`${label} ${formatDayMarker(iso)} 휴무로 표시`}
                            onClick={() => {
                              haptic();
                              update.mutate({ id: place.id, notes: toggleClosedDate(place.notes, iso) });
                            }}
                            className={cn(
                              "pressable tap-target shrink-0 h-8 px-2.5 inline-flex items-center gap-1 rounded-full border text-caption",
                              own ? "border-[var(--color-danger)] font-semibold text-[var(--color-danger)]" : "border-[var(--color-line-2)] text-[var(--color-text-2)]",
                            )}
                          >
                            <CalendarX2 aria-hidden className="w-3.5 h-3.5" /> {own ? "쉬는 날" : "휴무 표시"}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
      )}
      <p className="mt-4 pb-6 text-micro text-[var(--color-text-3)]">밤샘 운행과 영업일은 바뀔 수 있어 — 나가기 전에 한 번 더 확인해.</p>
    </>
  );
}
