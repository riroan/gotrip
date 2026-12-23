"use client";

// 공항 ↔ 숙소 길 — 출발 전엔 접어 두고, 도착한 날은 펼쳐서, 돌아가는 이틀은 '공항까지'로.
import { useState } from "react";
import { Check, ChevronDown, TrainFront } from "lucide-react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { airportsOf, ridesFor, stayAreaOf } from "@/lib/airport-access";
import { bookingIsoToInput } from "@/lib/booking-time";
import { chipClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export function AirportAccess({ trip, out = false, open = false, className }: { trip: TripDetail; out?: boolean; open?: boolean; className?: string }) {
  const airports = airportsOf(trip, out);
  const [code, setCode] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const airport = airports.find((a) => a.code === code) ?? airports[0];
  if (!airport) return null;
  const area = stayAreaOf(trip);
  const rides = ridesFor(airport, area);
  // 숙소 동네에 맞는 길이 있으면 그것만 먼저 — 짐 들고 서서 네 개를 비교하지 않게
  const fitting = rides.filter((x) => x.fits);
  const shown = all || fitting.length === 0 ? rides : fitting;
  const from = airports.length > 1 ? "공항" : airport.name.replace(/\(.*\)/, "");
  const to = area ? area.name : "시내";
  // 늦게 내리는 편 — 막차가 끊기는 시간대
  // 첫날(밤 비행기면 다음 날) 내리는 편만 — 귀국편만 적어 둔 여행에서 한국 도착 시각을 보지 않게
  const day2 = (trip.days[1] ?? trip.days[0])?.date.slice(0, 10) ?? "";
  const landing = !out ? trip.bookings.find((b) => b.kind === "flight" && b.endAt && bookingIsoToInput(b.endAt, b.localTime).slice(0, 10) <= day2) : undefined;
  const lands = landing?.endAt ? bookingIsoToInput(landing.endAt, landing.localTime).slice(11, 16) : null;
  const late = !!lands && (lands >= "21:00" || lands < "05:00");
  return (
    <details open={open} className={cn("group rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)]", className)}>
      <summary className="pressable list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-12 px-4 py-3 flex items-center gap-3">
        <TrainFront aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-cyan)]" />
        <span className="flex-1 min-w-0">
          <span className="block text-body-s font-semibold">{out ? `${to}에서 ${from}까지` : `${from}에서 ${to}까지`}</span>
          <span className={cn("block truncate text-caption group-open:hidden", late ? "font-semibold text-[var(--color-warn)]" : "text-[var(--color-text-3)]")}>
            {late ? `${lands} 도착 — 막차·늦은 체크인 확인` : rides.map((r) => r.ride.name).join(" · ")}
          </span>
        </span>
        <ChevronDown aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-text-3)] transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4">
        {airports.length > 1 && (
          <div role="group" aria-label="공항" className="mb-3 flex gap-2">
            {airports.map((a) => (
              <button key={a.code} type="button" aria-pressed={a.code === airport.code} onClick={() => setCode(a.code)} className={chipClass(a.code === airport.code)}>
                {a.name}
              </button>
            ))}
          </div>
        )}
        {airport.tip && <p className="mb-3 text-caption leading-relaxed text-[var(--color-text-2)]">{airport.tip}</p>}
        <ul className="divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
          {shown.map(({ ride, fits }) => (
            <li key={ride.ja} className="py-2.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-body-s font-semibold">{ride.name}</span>
                <span lang="ja" className="text-caption text-[var(--color-text-3)]">{ride.ja}</span>
              </div>
              <p className="text-body-s text-[var(--color-text)] tabular-nums">{ride.time}</p>
              <p className="text-caption leading-relaxed text-[var(--color-text-2)]">{ride.note}</p>
              {fits && area && (
                <p className="mt-0.5 text-caption font-semibold text-[var(--color-cyan)]">
                  <Check aria-hidden className="inline w-3.5 h-3.5 mr-1 align-[-0.15em]" />
                  {area.name} 쪽이면 이게 편해
                </p>
              )}
            </li>
          ))}
        </ul>
        {shown.length < rides.length && (
          <button type="button" onClick={() => setAll(true)} className="pressable w-full h-11 border-b border-[var(--color-line)] text-left truncate text-caption text-[var(--color-cyan)]">
            다른 길 {rides.length - shown.length}개 — {rides.slice(shown.length).map((r) => r.ride.name).join(" · ")}
          </button>
        )}
        <p className={cn("mt-2.5 text-caption leading-relaxed", late ? "font-semibold text-[var(--color-warn)]" : "text-[var(--color-text-3)]")}>
          {late ? `${lands} 도착이라 막차가 끊겼을 수 있어. 막차 시각과, 숙소에 늦은 체크인이 되는지 미리 확인해.` : out ? "시간은 대략이야. 그날 길찾기로 한 번 더 봐." : "시간은 대략이야. 밤 9시 넘어 내리면 막차부터 확인해."}
        </p>
      </div>
    </details>
  );
}
