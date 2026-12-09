// 읽기 전용 공유 페이지 — 로그인 없이 /s/<token> 으로 일정만 봄 (같이 가는 사람용).
// 보여주는 것: 여행 제목·기간, Day별 장소·시간, 항공·숙소의 시각. 보여주지 않는 것: 예약번호·메모·
// 여행 메모(와이파이 비번 등)·준비물·경비. 토큰은 추측 불가 랜덤, 주인이 끄면 즉시 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { SharedTripView } from "./shared-trip-view";
import { todayDayIndex } from "@/lib/trip-helpers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "공유된 일정 · gotrip", robots: { index: false, follow: false } };

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
export default async function SharedTripPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN.test(token)) notFound();
  const trip = await prisma.trip.findUnique({
    where: { shareToken: token },
    select: {
      title: true,
      startDate: true,
      endDate: true,
      timezone: true,
      coverColor: true,
      days: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          date: true,
          items: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              startTime: true,
              durationMin: true,
              place: { select: { name: true, alias: true, address: true, lat: true, lng: true, googlePlaceId: true } },
            },
          },
        },
      },
      bookings: {
        orderBy: { startAt: "asc" },
        select: { id: true, kind: true, title: true, startAt: true, endAt: true, localTime: true },
      },
    },
  });
  if (!trip) notFound();
  // 여행 중이면 오늘 Day 강조 (여행지 시간대 기준)
  const todayIdx = todayDayIndex(
    trip.days.map((d) => ({ date: d.date.toISOString() })) as Parameters<typeof todayDayIndex>[0],
    trip.timezone,
  );
  return <SharedTripView trip={trip} todayIdx={todayIdx} />;
}
