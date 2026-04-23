import Link from "next/link";
import { listTripsForUser } from "./trips/actions";
import { TripCard } from "./trips/trip-card";

export default async function HomePage() {
  const trips = await listTripsForUser();

  if (trips.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="text-5xl mb-4">🧳</div>
        <h1 className="text-xl font-bold mb-2">아직 여행이 없어</h1>
        <p className="text-sm text-[color:var(--color-fg-muted)] max-w-xs mb-8">
          첫 여행을 만들어봐. 날짜 정하고 가고 싶은 곳 붙여넣으면 끝.
        </p>
        <Link
          href="/trips/new"
          className="rounded-full bg-[color:var(--color-accent-cyan)] text-[color:var(--color-bg)] font-semibold px-6 py-3 transition hover:scale-[1.02]"
        >
          새 여행 만들기
        </Link>
      </div>
    );
  }

  return (
    <div className="flex-1 px-5 pt-6 pb-28">
      <h1 className="text-2xl font-bold mb-5 tracking-tight">내 여행</h1>
      <ul className="grid gap-3">
        {trips.map((t) => (
          <TripCard key={t.id} trip={t} />
        ))}
      </ul>

      <Link
        href="/trips/new"
        aria-label="새 여행"
        className="fixed right-5 bottom-6 w-14 h-14 rounded-full bg-[color:var(--color-accent-cyan)] text-[color:var(--color-bg)] flex items-center justify-center text-3xl font-light shadow-lg hover:scale-105 transition"
      >
        +
      </Link>
    </div>
  );
}
