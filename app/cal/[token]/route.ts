// 캘린더 구독 — 로그인 없이 /cal/<token>.ics 를 캘린더 앱이 주기적으로 받아 감.
// 토큰은 계정마다 하나인 랜덤 값, 설정에서 끄면 바로 404.
import { prisma } from "@/lib/db";
import { calendarFeed } from "@/lib/calendar-feed";

const TOKEN = /^([A-Za-z0-9_-]{20,64})(?:\.ics)?$/;
const KEEP_DAYS = 60; // 끝난 여행은 두 달까지만

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = TOKEN.exec((await ctx.params).token)?.[1];
  const user = token ? await prisma.user.findUnique({ where: { calendarToken: token }, select: { id: true } }) : null;
  if (!user) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const trips = await prisma.trip.findMany({
    where: { userId: user.id, endDate: { gte: new Date(Date.now() - KEEP_DAYS * 86_400_000) } },
    orderBy: { startDate: "asc" },
    select: {
      id: true,
      title: true,
      notes: true,
      places: { where: { category: "stay" }, select: { lat: true, lng: true, address: true } },
      days: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          date: true,
          title: true,
          items: {
            orderBy: { order: "asc" },
            select: { id: true, startTime: true, durationMin: true, place: { select: { name: true, alias: true, address: true } } },
          },
        },
      },
      bookings: {
        orderBy: { startAt: "asc" },
        select: { id: true, kind: true, title: true, startAt: true, endAt: true, localTime: true, location: true },
      },
    },
  });
  return new Response(calendarFeed(trips), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="gotrip.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
