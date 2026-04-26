import { listTripsForUser } from "./trips/actions";
import { TripCard } from "./trips/trip-card";
import { Button, EmptyState, Fab } from "@/components/ui";
import Link from "next/link";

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

      <ul className="grid gap-3">
        {trips.map((t) => (
          <TripCard key={t.id} trip={t} />
        ))}
      </ul>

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
