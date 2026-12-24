import { listTripsForUser, getNextPrep, getTodaySummary } from "./trips/actions";
import { ChartNoAxesColumn, Luggage, Map as MapIcon } from "lucide-react";
import { TripCard } from "./trips/trip-card";
import { RefreshOnNewDay } from "@/components/refresh-on-new-day";
import { buttonClass, EmptyState, Fab } from "@/components/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import { tripStatus } from "@/lib/trip-helpers";
import { WarmTrip } from "./warm-trip";
import { InstallHint } from "@/components/install-hint";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string }>;
}) {
  const trips = await listTripsForUser();

  // 홈 화면 아이콘으로 실행(start_url ?source=pwa) + 진행 중 여행이 딱 하나면 바로 그 여행으로
  // (TripIt 처럼 여행 중엔 앱을 열자마자 오늘 일정). 앱 안에서 홈으로 오는 링크는 파라미터가
  // 없어 목록이 그대로 보임 → 뒤로 가기 루프 없음.
  if ((await searchParams).source === "pwa") {
    const ongoing = trips.filter(
      (t) => tripStatus(t.startDate, t.endDate, t.timezone).kind === "ongoing",
    );
    if (ongoing.length === 1) redirect(`/trips/${ongoing[0].id}`);
  }

  if (trips.length === 0) {
    return (
      <>
        <RefreshOnNewDay renderedAt={serverNow()} />
        <EmptyState
          icon={<Luggage aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
          title="아직 여행이 없어"
          description="첫 여행을 만들어봐. 날짜와 가고 싶은 곳부터. 드래그로 일자별 배치."
          action={
            <Link href="/trips/new" className={buttonClass({ size: "lg" })}>
              새 여행 만들기
            </Link>
          }
        />
      </>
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
  // 여행 중 카드에 오늘 일정 요약
  const todaySummaries = new Map(
    await Promise.all(
      ongoing.map(async ({ trip }) => [trip.id, await getTodaySummary(trip.id, trip.timezone)] as const),
    ),
  );
  // 가장 가까운 다가오는 여행 카드엔 다음에 할 준비 하나
  const soonest = upcoming[0];
  const nextPrep = soonest?.status.kind === "upcoming" ? await getNextPrep(soonest.trip.id, soonest.status.daysUntil) : null;

  return (
    <div className="flex-1 px-5 pt-8 pb-28 max-w-md lg:max-w-4xl mx-auto w-full">
      <InstallHint />
      <WarmTrip />
      <RefreshOnNewDay renderedAt={serverNow()} />
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-display font-bold tracking-tight">
          내 여행
        </h1>
        <div className="flex items-center gap-3">
          {/* 모든 여행의 장소·동선을 한 지도에 */}
          <Link href="/map" prefetch className="tap-target tap-text inline-flex items-center gap-1 text-caption font-semibold text-[var(--color-cyan)]">
            <MapIcon aria-hidden className="w-3.5 h-3.5" />
            전체 지도
          </Link>
          {/* 모든 여행을 합친 숫자 — 날 수·쓴 돈·단골 */}
          <Link href="/stats" prefetch className="tap-target tap-text inline-flex items-center gap-1 text-caption font-semibold text-[var(--color-cyan)]">
            <ChartNoAxesColumn aria-hidden className="w-3.5 h-3.5" />
            결산
          </Link>
          <span className="text-micro tracking-wider uppercase text-[var(--color-text-4)] font-mono">
            {trips.length}
          </span>
        </div>
      </div>

      {ongoing.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 mb-7">
          {ongoing.map(({ trip, status }) => (
            <TripCard key={trip.id} trip={trip} status={status} today={todaySummaries.get(trip.id)} />
          ))}
        </ul>
      )}

      {upcoming.length > 0 && (
        <section className="mb-7">
          <SectionLabel>다가오는 여행</SectionLabel>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {upcoming.map(({ trip, status }, i) => (
              <TripCard key={trip.id} trip={trip} status={status} prep={i === 0 ? nextPrep : null} />
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 &&
        (hasCurrent ? (
          // 지난 여행은 기본 접힘 — 지금/다음 여행에 집중. <details> 라 JS 없이 동작.
          <details className="group">
            <summary className="tap-target list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-1.5 mb-3 text-caption font-semibold text-[var(--color-text-3)]">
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
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {past.map(({ trip, status }) => (
                <TripCard key={trip.id} trip={trip} status={status} />
              ))}
            </ul>
          </details>
        ) : (
          <section>
            <SectionLabel>지난 여행</SectionLabel>
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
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

// 서버 컴포넌트는 요청마다 한 번 그려짐
function serverNow() {
  return Date.now();
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-caption font-semibold text-[var(--color-text-3)]">
      {children}
    </h2>
  );
}
