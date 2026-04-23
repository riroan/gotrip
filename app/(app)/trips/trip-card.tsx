import Link from "next/link";

type TripCardProps = {
  trip: {
    id: number;
    title: string;
    startDate: Date;
    endDate: Date;
    coverColor: string | null;
    timezone: string;
    _count: { places: number };
  };
};

const weekday = ["일", "월", "화", "수", "목", "금", "토"];

function fmt(d: Date) {
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function TripCard({ trip }: TripCardProps) {
  const nights = daysBetween(trip.startDate, trip.endDate);
  const days = nights + 1;
  const bar = trip.coverColor ?? "var(--color-cyan)";

  return (
    <li>
      <Link
        href={`/trips/${trip.id}`}
        className="liftable group flex gap-4 p-4 rounded-[var(--radius-lg)]
                   bg-[var(--color-surface)] border border-[var(--color-line)]
                   hover:border-[var(--color-line-2)] hover:bg-[var(--color-elevated)]
                   focus-visible:border-[var(--color-cyan)]"
      >
        <div
          aria-hidden
          className="w-1 self-stretch rounded-full transition-[width] group-hover:w-1.5"
          style={{ background: bar }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[var(--text-title)] font-bold truncate tracking-tight">
              {trip.title}
            </h3>
            <span className="text-[var(--text-micro)] font-mono tracking-wider text-[var(--color-text-3)] uppercase shrink-0">
              {nights}박 {days}일
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[var(--text-caption)] text-[var(--color-text-3)]">
            <span className="font-mono">
              {fmt(trip.startDate)} – {fmt(trip.endDate)}
            </span>
            <span className="opacity-40">·</span>
            <span>{trip.timezone.replace("Asia/", "")}</span>
            <span className="opacity-40">·</span>
            <span className="font-mono tabular-nums">
              장소 {trip._count.places}
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
