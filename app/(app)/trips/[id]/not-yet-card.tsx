"use client";

// 귀국 열흘 전부터 — 못 가고 지나간 곳·날짜 안 정한 곳을 모아 남은 날에. 어제 것은 CarryOver 가 챙기지만 넘기면 지난 날에 묻혔음.
import { useState } from "react";
import { MapPinned } from "lucide-react";
import { bookingEventsOn, reservedFor } from "@/lib/booking-time";
import { useLocalStorageString } from "@/lib/hooks/use-local-storage";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { useTripWeather } from "@/lib/hooks/use-weather";
import { notYet } from "@/lib/not-yet";
import { placeLabel } from "@/lib/place-label";
import { SpreadSheet } from "./sheets";
import { useAssignMany } from "./use-assign-many";

export function NotYetCard({ trip, todayIdx }: { trip: TripDetail; todayIdx: number }) {
  const [open, setOpen] = useState(false);
  const weather = useTripWeather(trip);
  const assign = useAssignMany(trip);
  // '안 갈래' 한 곳은 다시 안 물음 (이 기기). 그 뒤 새로 못 간 곳이 생기면 그것만
  const [skipped, setSkipped] = useLocalStorageString(`gotrip:not-yet:${trip.id}`);
  const skip = new Set((skipped ?? "").split(",").filter(Boolean).map(Number));
  // 오늘 예약해 둔 곳은 아직 갈 곳
  const tonight = bookingEventsOn(trip.bookings, trip.days[todayIdx].date.slice(0, 10)).map((e) => e.booking);
  const { missed, saved } = notYet(trip, todayIdx);
  const places = [...missed, ...saved].filter((p) => !skip.has(p.id) && !reservedFor(tonight, [p.name, p.alias]));
  if (places.length === 0) return null;
  const nMissed = places.filter((p) => missed.includes(p)).length;
  const nSaved = places.length - nMissed;
  return (
    <section aria-label="아직 못 가 본 곳" className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
      <h3 className="flex items-center gap-2 text-body-s font-semibold">
        <MapPinned aria-hidden className="w-4 h-4 shrink-0 text-[var(--color-amber)]" />
        아직 못 가 본 곳 {places.length}곳
      </h3>
      <p className="mt-1 text-body-s line-clamp-2">
        {places.slice(0, 5).map((p) => placeLabel(p)).join(" · ")}
        {places.length > 5 && ` 외 ${places.length - 5}곳`}
      </p>
      <p className="mt-0.5 text-micro text-[var(--color-text-3)] tabular-nums">
        {[nMissed > 0 && `지난 날에 못 간 곳 ${nMissed}`, nSaved > 0 && `날짜 안 정한 곳 ${nSaved}`].filter(Boolean).join(" · ")} — 떠나기까지 {trip.days.length - 1 - todayIdx}일
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pressable flex-1 h-11 rounded-[var(--radius-md)] border border-[var(--color-line-2)] text-caption font-semibold"
        >
          남은 날에 나눠 넣기
        </button>
        <button
          type="button"
          onClick={() => setSkipped([...skip, ...places.map((p) => p.id)].join(","))}
          className="pressable shrink-0 h-11 px-4 text-caption text-[var(--color-text-2)]"
        >
          안 갈래
        </button>
      </div>
      <SpreadSheet open={open} onOpenChange={setOpen} trip={trip} places={places} from={todayIdx + 1} weather={weather} onApply={assign} />
    </section>
  );
}
