"use client";

// 여행 중 축제·스모·벼룩시장 — 몇 달 전 계획 때 그날을 비워 두게. 담으면 하루짜리는 그날에, 여러 날 하는 건 날짜 미정으로.
import { useState } from "react";
import { Check, PartyPopper, Plus } from "lucide-react";
import { useCreatePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { stayHomeOn } from "@/lib/day-hops";
import { baseCity, cityOf } from "@/lib/day-title";
import { festivalsIn, festivalsOn, type FestivalDay } from "@/lib/festivals";
import { haptic } from "@/lib/haptic";
import { useToast } from "@/lib/toast";
import { formatDayMarker } from "@/lib/trip-helpers";
import { cn } from "@/lib/utils";

/** 그날 묵는 도시에서 하는 것 */
export function festivalsOnDay(trip: TripDetail, iso: string): FestivalDay[] {
  return festivalsOn(baseCity(cityOf(stayHomeOn(trip, iso)), trip.title, trip.timezone), iso);
}

const FIRST = 4;

export function FestivalCard({ trip }: { trip: TripDetail }) {
  const [all, setAll] = useState(false);
  const create = useCreatePlace(trip.id);
  const { show } = useToast();
  const list = festivalsIn(
    trip.days.map((d) => d.date.slice(0, 10)),
    (iso) => baseCity(cityOf(stayHomeOn(trip, iso)), trip.title, trip.timezone),
  );
  if (list.length === 0) return null;
  function add(x: FestivalDay) {
    const day = x.from === x.to ? trip.days.find((d) => d.date.slice(0, 10) === x.from) : undefined;
    haptic();
    create.mutate({ name: x.name, address: x.ja, lat: x.lat, lng: x.lng, category: "sight", notes: x.note, dayId: day?.id });
    show({ variant: "success", title: day ? `${formatDayMarker(day.date)}에 넣었어` : "날짜 미정에 담았어", description: x.name });
  }
  return (
    <section aria-label="여행 중 축제·시장" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] px-4 pt-4 pb-2">
      <h3 className="flex items-center gap-1.5 text-caption font-semibold text-[var(--color-text-3)]">
        <PartyPopper aria-hidden className="w-4 h-4" /> 여행 중 축제·시장
      </h3>
      <ul className="mt-1 divide-y divide-[var(--color-line)]">
        {(all ? list : list.slice(0, FIRST)).map((x) => {
          // 달마다 여는 시장은 날마다 따로 — 다른 날에 넣은 건 안 담은 걸로
          const has = trip.places.some((p) => {
            if (p.name !== x.name) return false;
            const on = trip.days.filter((d) => d.items.some((it) => it.placeId === p.id)).map((d) => d.date.slice(0, 10));
            return on.length === 0 || on.some((iso) => iso >= x.from && iso <= x.to);
          });
          return (
            <li key={`${x.name}${x.from}`} className="py-2 flex items-center gap-3">
              <span className="flex-1 min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2 text-body-s">
                  <b>{x.name}</b>
                  <span className="whitespace-nowrap tabular-nums text-caption text-[var(--color-amber)]">
                    {formatDayMarker(x.from)}
                    {x.to !== x.from && `–${formatDayMarker(x.to)}`}
                  </span>
                </span>
                <span className="block text-caption leading-snug text-[var(--color-text-3)]">{x.note}</span>
              </span>
              <button
                type="button"
                disabled={has}
                onClick={() => add(x)}
                aria-label={has ? `${x.name} 담았어` : `${x.name} 담기`}
                className={cn("pressable tap-target shrink-0 w-9 h-9 inline-flex items-center justify-center rounded-full", has ? "text-[var(--color-ok)]" : "border border-[var(--color-line-2)] text-[var(--color-cyan)]")}
              >
                {has ? <Check aria-hidden className="w-4 h-4" /> : <Plus aria-hidden className="w-4 h-4" />}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-3 min-h-9 text-micro text-[var(--color-text-4)]">
        <span className="flex-1 min-w-0">늘 하던 날짜라 바뀔 수 있어 — 가기 전에 확인</span>
        {!all && list.length > FIRST && (
          <button type="button" onClick={() => setAll(true)} className="pressable tap-target shrink-0 text-caption text-[var(--color-cyan)]">
            {list.length - FIRST}개 더
          </button>
        )}
      </div>
    </section>
  );
}

/** 오늘·내일 화면의 한 줄 */
export function FestivalLine({ trip, iso, className }: { trip: TripDetail; iso: string; className?: string }) {
  // 보름·두 달씩 하는 건 시작하는 날·여행 첫날과 끝나기 사흘 전·마지막 날, 문 닫은 곳이 많은 1/1에만 — 날마다 같은 줄이 뜨지 않게
  const long = (x: FestivalDay) => Date.parse(x.to) - Date.parse(x.from) >= 5 * 86_400_000;
  const left = (x: FestivalDay) => (Date.parse(x.to) - Date.parse(iso)) / 86_400_000;
  const list = festivalsOnDay(trip, iso).filter((x) => !long(x) || x.from === iso || iso === trip.startDate.slice(0, 10) || left(x) === 3 || left(x) === 0 || iso.endsWith("-01-01"));
  if (list.length === 0) return null;
  return (
    <div className={cn("flex items-start gap-1.5 text-micro text-[var(--color-amber)]", className)}>
      <PartyPopper aria-hidden className="mt-px w-3.5 h-3.5 shrink-0" />
      <span className="min-w-0">
        {list.map((x) => (
          <span key={x.name} className="block">
            <b>{x.name}</b>
            {long(x) && (left(x) === 0 ? " (마지막 날)" : ` (${formatDayMarker(x.to)}까지)`)} — {x.note}
          </span>
        ))}
      </span>
    </div>
  );
}
