import { listTripsForUser } from "./trips/actions";
import { TripCard } from "./trips/trip-card";
import { Button, EmptyState, Fab } from "@/components/ui";
import Link from "next/link";
import { tripStatus } from "@/lib/trip-helpers";

export default async function HomePage() {
  const trips = await listTripsForUser();

  if (trips.length === 0) {
    return (
      <EmptyState
        title="아직 여행이 없어"
        description="첫 여행을 만들어봐. 날짜와 가고 싶은 곳부터. 드래그로 일자별 배치."
        action={
          <Link href="/trips/new">
            <Button size="lg">새 여행 만들기</Button>
          </Link>
        }
      />
    );
  }

  // Airbnb "여행" 탭처럼: 진행 중 → 다가오는(가까운 순) → 지난(최근 순, 접힘).
  const withStatus = trips.map((t) => ({
    trip: t,
    status: tripStatus(t.startDate, t.endDate, t.timezone),
  }));
  const ongoing = withStatus.filter((x) => x.status.kind === "ongoing");
  const upcoming = withStatus
    .filter((x) => x.status.kind === "upcoming")
    .sort((a, b) => a.trip.startDate.getTime() - b.trip.startDate.getTime());
  const past = withStatus.filter((x) => x.status.kind === "past"); // 이미 startDate desc
  const hasCurrent = ongoing.length + upcoming.length > 0;

  return (
    <div className="flex-1 px-5 pt-8 pb-28 max-w-md mx-auto w-full">
      <div className="flex items-baseline justify-between mb-6">
        <h1 className="text-[var(--text-display)] font-bold tracking-tight">
          내 여행
        </h1>
        <span className="text-[var(--text-micro)] tracking-wider uppercase text-[var(--color-text-4)] font-mono">
          {trips.length}
        </span>
      </div>

      {ongoing.length > 0 && (
        <ul className="grid gap-3 mb-7">
          {ongoing.map(({ trip, status }) => (
            <TripCard key={trip.id} trip={trip} status={status} />
          ))}
        </ul>
      )}

      {upcoming.length > 0 && (
        <section className="mb-7">
          <SectionLabel>다가오는 여행</SectionLabel>
          <ul className="grid gap-3">
            {upcoming.map(({ trip, status }) => (
              <TripCard key={trip.id} trip={trip} status={status} />
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 &&
        (hasCurrent ? (
          // 지난 여행은 기본 접힘 — 지금/다음 여행에 집중. <details> 라 JS 없이 동작.
          <details className="group">
            <summary className="tap-target list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-1.5 mb-3 text-[var(--text-caption)] font-semibold text-[var(--color-text-3)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-3.5 h-3.5 transition-transform group-open:rotate-90"
                aria-hidden
              >
                <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              지난 여행 {past.length}
            </summary>
            <ul className="grid gap-3">
              {past.map(({ trip, status }) => (
                <TripCard key={trip.id} trip={trip} status={status} />
              ))}
            </ul>
          </details>
        ) : (
          <section>
            <SectionLabel>지난 여행</SectionLabel>
            <ul className="grid gap-3">
              {past.map(({ trip, status }) => (
                <TripCard key={trip.id} trip={trip} status={status} />
              ))}
            </ul>
          </section>
        ))}

      <Fab href="/trips/new" label="새 여행">
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" aria-hidden>
          <path
            d="M12 5v14M5 12h14"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
          />
        </svg>
      </Fab>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-[var(--text-caption)] font-semibold text-[var(--color-text-3)]">
      {children}
    </h2>
  );
}
