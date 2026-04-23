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
  // UTC 자정으로 저장한 날짜를 그대로 읽어 YYYY.MM.DD (요) 로 표현
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} (${weekday[d.getUTCDay()]})`;
}

function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function TripCard({ trip }: TripCardProps) {
  const nights = daysBetween(trip.startDate, trip.endDate);
  const days = nights + 1;

  const bar = trip.coverColor ?? "var(--color-accent-cyan)";

  return (
    <li>
      <Link
        href={`/trips/${trip.id}`}
        className="flex gap-4 p-4 rounded-[var(--radius-bento)] bg-[color:var(--color-surface)] border border-[color:var(--color-border)] transition hover:border-[color:var(--color-fg-muted)]"
      >
        <div
          aria-hidden
          className="w-1.5 self-stretch rounded-full"
          style={{ background: bar }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-bold text-base truncate">{trip.title}</h3>
            <span className="text-[10px] font-mono tracking-wider text-[color:var(--color-fg-muted)] uppercase shrink-0">
              {nights}박 {days}일
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-[color:var(--color-fg-muted)]">
            <span className="font-mono">
              {fmt(trip.startDate)} — {fmt(trip.endDate)}
            </span>
            <span className="opacity-40">·</span>
            <span>{trip.timezone.replace("Asia/", "")}</span>
            <span className="opacity-40">·</span>
            <span>장소 {trip._count.places}</span>
          </div>
        </div>
      </Link>
    </li>
  );
}
