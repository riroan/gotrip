import { prisma } from "@/lib/db";
import { requireUserIdOrLogin } from "@/lib/auth-server";
import { tripStats } from "@/lib/trip-stats";
import { StatsView } from "./stats-view";

// 여행 결산 — 지금까지 다녀온 모든 여행을 합친 숫자.
export default async function StatsPage() {
  const userId = await requireUserIdOrLogin();
  const trips = await prisma.trip.findMany({
    where: { userId },
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      _count: { select: { places: true } },
      days: { select: { _count: { select: { items: { where: { visitedAt: { not: null } } } } } } },
      expenses: { select: { amount: true, currency: true, category: true, memo: true } },
    },
  });
  const stats = tripStats(
    trips.map((t) => ({
      id: t.id,
      title: t.title,
      startDate: t.startDate.toISOString(),
      endDate: t.endDate.toISOString(),
      places: t._count.places,
      visited: t.days.reduce((a, d) => a + d._count.items, 0),
      expenses: t.expenses,
    })),
    new Date().toISOString().slice(0, 10),
  );
  return <StatsView stats={stats} />;
}
