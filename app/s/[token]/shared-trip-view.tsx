// 읽기 전용 공유 일정 화면 (데이터는 page.tsx 가 토큰으로 조회해 넘김)
import { ArrowDown, ChevronRight } from "lucide-react";
import { HotelIcon, PlaneIcon, ReserveIcon, TrainIcon } from "@/app/(app)/trips/[id]/booking-icons";
import { formatDayMarker, timezoneCity } from "@/lib/trip-helpers";
import { bookingEventsOn, formatBookingEnd, formatBookingTime, isBookingPast } from "@/lib/booking-time";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { addMinutes } from "@/lib/time-order";
import { BrandMark } from "@/components/ui";

const KIND_ICON: Record<string, (p: { className?: string }) => React.ReactNode> = { flight: PlaneIcon, stay: HotelIcon, transport: TrainIcon, activity: ReserveIcon };

type SharedPlace = { name: string; alias: string | null; address: string | null; lat: number | null; lng: number | null; googlePlaceId: string | null };
export type SharedTrip = {
  title: string;
  startDate: Date;
  endDate: Date;
  timezone: string;
  coverColor: string | null;
  days: { id: number; date: Date; title: string | null; items: { id: number; startTime: string | null; durationMin: number | null; place: SharedPlace }[] }[];
  bookings: { id: number; kind: string; title: string; startAt: Date; endAt: Date | null; localTime: boolean }[];
};

function mapsUrl(p: SharedPlace) {
  const q = encodeURIComponent(p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : [p.name, p.address].filter(Boolean).join(" "));
  const id = p.googlePlaceId ? `&query_place_id=${encodeURIComponent(p.googlePlaceId)}` : "";
  return `https://www.google.com/maps/search/?api=1&query=${q}${id}`;
}

const FOLD = "pressable list-none [&::-webkit-details-marker]:hidden flex items-center gap-1 min-h-11 text-caption font-semibold text-[var(--color-text-3)] cursor-pointer";

export function SharedTripView({ trip, todayIdx = -1 }: { trip: SharedTrip; todayIdx?: number }) {
  // 날마다 그날 출발·도착·체크인 — 비행기만 있는 마지막 날이 '아직 안 정했어' 로 보이던 것
  const bookings = trip.bookings.map((b) => ({ ...b, startAt: b.startAt.toISOString(), endAt: b.endAt?.toISOString() ?? null }));
  const events = trip.days.map((d) => bookingEventsOn(bookings, d.date.toISOString().slice(0, 10)));
  const blank = (i: number) => i !== todayIdx && !!trip.days[i] && !trip.days[i].title && trip.days[i].items.length === 0 && events[i].length === 0;
  // 여행 중에 보는 가족에겐 지금부터가 먼저 — 끝난 예약·지난 날은 접어 둠
  const isPast = (b: SharedTrip["bookings"][number]) => {
    // 체크아웃을 안 적은 숙소는 아직 묵는 중일 수 있고, 오늘 끝난 건 아직 볼 일이 있음 (예약 탭과 같게)
    if (todayIdx < 0 || (b.kind === "stay" && !b.endAt)) return false;
    const end = (b.endAt ?? b.startAt).toISOString();
    return isBookingPast({ ...b, startAt: b.startAt.toISOString(), endAt: end }, trip.timezone) && end.slice(0, 10) < trip.days[todayIdx].date.toISOString().slice(0, 10);
  };
  const done = trip.bookings.filter(isPast);
  const ahead = trip.bookings.filter((b) => !isPast(b));
  const bookingRow = (b: SharedTrip["bookings"][number]) => (
    <li key={b.id} className="flex items-baseline gap-2 text-body-s">
      <span aria-hidden className="text-[var(--color-text-3)]">
        {(() => {
          const K = KIND_ICON[b.kind];
          return K ? <K className="w-3.5 h-3.5" /> : "•";
        })()}
      </span>
      <span className="min-w-0">
        <span className="block break-words font-medium">{b.title}</span>
        <span className="block font-mono tabular-nums text-caption text-[var(--color-text-2)]">
          {formatBookingTime(b.startAt.toISOString(), b.localTime)}
          {b.endAt && <> → {formatBookingEnd(b.startAt.toISOString(), b.endAt.toISOString(), b.localTime)}</>}
        </span>
      </span>
    </li>
  );
  const dayRow = (d: SharedTrip["days"][number], i: number) => {
    // 아무것도 안 정한 날이 이어지면 한 줄로 — 한 달 일정에서 '아직 일정 없음' 카드가 스무 개씩 이어지던 것
    if (blank(i)) {
      if (blank(i - 1)) return null;
      let end = i;
      while (blank(end + 1)) end++;
      return (
        <li key={d.id} className="px-3.5 py-1 text-caption text-[var(--color-text-3)]">
          <span className="font-mono tabular-nums">
            {formatDayMarker(d.date)}
            {end > i && ` – ${formatDayMarker(trip.days[end].date)}`}
          </span>{" "}
          · 아직 안 정했어
        </li>
      );
    }
    // 체크인·체크아웃 줄에 나온 숙소는 장소로 또 안 보이게
    const items = d.items.filter((it) => !events[i].some((e) => e.booking.kind === "stay" && e.booking.title === it.place.name));
    return (
    <li
      key={d.id}
      id={i === todayIdx ? "today" : undefined}
      className={
        "scroll-mt-4 rounded-[var(--radius-xl)] border bg-[var(--color-surface)] p-3.5 " +
        (i === todayIdx ? "border-[var(--color-cyan)]" : "border-[var(--color-line)]")
      }
    >
      <h2 className="flex items-baseline gap-2.5 mb-2">
        <span className="font-mono text-caption font-bold tracking-[0.14em] text-[var(--color-cyan)]">
          DAY {String(i + 1).padStart(2, "0")}
        </span>
        <span className="text-body-s text-[var(--color-text-2)]">{formatDayMarker(d.date)}</span>
        {i === todayIdx && (
          <span className="font-mono text-micro font-bold px-1.5 py-0.5 rounded bg-[var(--color-cyan)] text-[var(--color-app)]">
            TODAY
          </span>
        )}
      </h2>
      {d.title && <p className="-mt-1 mb-1.5 text-body font-semibold break-words">{d.title}</p>}
      {events[i].length > 0 && (
        <ul className="mb-1.5 flex flex-col gap-1" aria-label="그날 예약">
          {events[i].map((e) => (
            <li key={`${e.booking.id}-${e.label}`} className="flex items-baseline gap-2 text-caption text-[var(--color-text-2)]">
              <span className="shrink-0 font-mono tabular-nums">{e.time}</span>
              <span className="shrink-0 text-[var(--color-text-3)]">{e.label}</span>
              <span className="min-w-0 break-words">{e.booking.title}</span>
            </li>
          ))}
        </ul>
      )}
      {items.length === 0 ? (
        !d.title && events[i].length === 0 && <p className="text-caption text-[var(--color-text-3)]">아직 일정 없음</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {items.map((it, j) => (
            <li key={it.id} className="flex items-start gap-3 py-1.5">
              <span className="w-5 shrink-0 font-mono text-caption text-[var(--color-text-3)] text-right">{j + 1}</span>
              <div className="min-w-0 flex-1">
                <a
                  href={mapsUrl(it.place)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="line-clamp-2 leading-snug text-body font-medium underline-offset-4 hover:underline"
                >
                  {placeLabel(it.place)}
                </a>
                {placeSubLabel(it.place) && (
                  <span className="block truncate text-micro text-[var(--color-text-3)]">{placeSubLabel(it.place)}</span>
                )}
              </div>
              {it.startTime && (
                <span className="shrink-0 font-mono tabular-nums text-caption text-[var(--color-text-2)]">
                  {it.startTime}
                  {it.durationMin ? `–${addMinutes(it.startTime, it.durationMin) ?? ""}` : ""}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </li>
    );
  };
  const from = Math.max(todayIdx, 0);
  return (
    <main className="min-h-dvh px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-16 max-w-md mx-auto w-full">
      <BrandMark className="text-title mb-6" />
      <div className="flex gap-3 mb-6">
        <span aria-hidden className="w-1 rounded-full" style={{ background: trip.coverColor ?? "var(--color-cyan)" }} />
        <div>
          <h1 className="text-display font-bold tracking-tight">{trip.title}</h1>
          <p className="text-caption text-[var(--color-text-3)] font-mono mt-1">
            {formatDayMarker(trip.startDate)} – {formatDayMarker(trip.endDate)} · {timezoneCity(trip.timezone)}
          </p>
        </div>
      </div>

      {todayIdx >= 0 && (
        <a
          href="#today"
          className="pressable mb-4 flex items-center justify-center h-10 rounded-[var(--radius-md)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-caption font-semibold"
        >
          오늘(DAY {todayIdx + 1}) 일정 보기 <ArrowDown aria-hidden className="inline w-4 h-4 align-[-0.15em]" />
        </a>
      )}

      {trip.bookings.length > 0 && (
        <section aria-label="항공·숙소·예약" className="mb-6 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] p-3.5">
          <h2 className="text-caption font-semibold text-[var(--color-text-3)] mb-2">항공·숙소·예약</h2>
          <ul className="flex flex-col gap-1.5">{ahead.map(bookingRow)}</ul>
          {done.length > 0 && (
            <details className="group">
              <summary className={FOLD}>
                <ChevronRight aria-hidden className="w-4 h-4 transition-transform group-open:rotate-90" />
                지난 예약 {done.length}개
              </summary>
              <ul className="mt-1.5 flex flex-col gap-1.5">{done.map(bookingRow)}</ul>
            </details>
          )}
        </section>
      )}

      {from > 0 && (
        <details className="group mb-3">
          <summary className={FOLD}>
            <ChevronRight aria-hidden className="w-4 h-4 transition-transform group-open:rotate-90" />
            지난 {from}일 보기
          </summary>
          <ol className="mt-2 flex flex-col gap-3">{trip.days.slice(0, from).map(dayRow)}</ol>
        </details>
      )}
      <ol className="flex flex-col gap-3">
        {trip.days.slice(from).map((d, i) => dayRow(d, from + i))}
      </ol>
      <p className="mt-8 text-center text-micro text-[var(--color-text-4)]">gotrip 으로 만든 일정 · 읽기 전용</p>
    </main>
  );
}
