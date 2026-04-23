import Link from "next/link";
import { notFound } from "next/navigation";
import { getTripById } from "../actions";

const weekday = ["일", "월", "화", "수", "목", "금", "토"];

function dayMarker(d: Date) {
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

export default async function TripPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tripId = Number.parseInt(id, 10);
  if (!Number.isFinite(tripId)) notFound();

  const trip = await getTripById(tripId);
  if (!trip) notFound();

  const days = trip.days;
  const totalPlaces = trip.places.length;
  const unassigned = trip.places.filter(
    (p) => !days.some((d) => d.items.some((it) => it.placeId === p.id)),
  ).length;

  return (
    <div className="flex-1 px-5 pt-4 pb-24">
      <div className="flex items-center gap-3 mb-4">
        <Link
          href="/"
          aria-label="뒤로"
          className="w-9 h-9 -ml-2 flex items-center justify-center rounded-full text-[color:var(--color-fg-muted)] hover:bg-[color:var(--color-surface)]"
        >
          ←
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-bold tracking-tight truncate">{trip.title}</h1>
          <p className="text-xs text-[color:var(--color-fg-muted)] mt-0.5 font-mono">
            {dayMarker(trip.startDate)} — {dayMarker(trip.endDate)} ·{" "}
            {trip.timezone.replace("Asia/", "")}
          </p>
        </div>
      </div>

      <div className="flex gap-2 text-[11px] font-mono tracking-wider uppercase text-[color:var(--color-fg-muted)] mb-5">
        <span className="px-2 py-1 rounded bg-[color:var(--color-surface)]">
          {days.length} DAYS
        </span>
        <span className="px-2 py-1 rounded bg-[color:var(--color-surface)]">
          {totalPlaces} PLACES
        </span>
        {unassigned > 0 && (
          <span className="px-2 py-1 rounded bg-[color:var(--color-accent-amber)]/10 text-[color:var(--color-accent-amber)]">
            {unassigned} 미배치
          </span>
        )}
      </div>

      <div className="space-y-3">
        {days.map((d, idx) => (
          <section
            key={d.id}
            className="rounded-[var(--radius-bento)] border border-[color:var(--color-border)] bg-[color:var(--color-surface)]/50 p-4"
          >
            <header className="flex items-baseline justify-between mb-2">
              <h2 className="font-bold">
                <span className="font-mono text-[color:var(--color-accent-cyan)] mr-2">
                  DAY {String(idx + 1).padStart(2, "0")}
                </span>
                <span className="text-sm font-medium text-[color:var(--color-fg-muted)]">
                  {dayMarker(d.date)}
                </span>
              </h2>
              <span className="text-[11px] font-mono text-[color:var(--color-fg-muted)]">
                {d.items.length} STOPS
              </span>
            </header>

            {d.items.length === 0 ? (
              <p className="text-xs text-[color:var(--color-fg-subtle)] py-4 text-center">
                아직 비어 있음. Week 3의 드래그앤드롭이 들어오면 여기 채워짐.
              </p>
            ) : (
              <ul className="space-y-2">
                {d.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[color:var(--color-bg)] border border-[color:var(--color-border)]"
                  >
                    <span className="font-mono text-[color:var(--color-accent-amber)] font-bold">
                      {item.order + 1}
                    </span>
                    <span className="flex-1 text-sm font-medium">
                      {item.place.name}
                    </span>
                    {item.startTime && (
                      <span className="font-mono text-xs text-[color:var(--color-fg-muted)]">
                        {item.startTime}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="mt-8 p-4 rounded-lg bg-[color:var(--color-surface)]/50 border border-dashed border-[color:var(--color-border)] text-center">
        <p className="text-sm text-[color:var(--color-fg-muted)]">
          Week 2 남은 작업: Place 추가 (Google Places Autocomplete) · 지도 탭
        </p>
      </div>
    </div>
  );
}
