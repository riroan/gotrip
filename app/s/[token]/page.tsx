// 읽기 전용 공유 페이지 — 로그인 없이 /s/<token> 으로 일정만 봄 (같이 가는 사람용).
// 보여주는 것: 여행 제목·기간, Day별 장소·시간, 항공·숙소의 시각. 보여주지 않는 것: 예약번호·메모·
// 여행 메모(와이파이 비번 등)·준비물·경비. 토큰은 추측 불가 랜덤, 주인이 끄면 즉시 404.
import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { SharedTripView } from "./shared-trip-view";
import { formatDayMarker, todayDayIndex } from "@/lib/trip-helpers";

export const dynamic = "force-dynamic";

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
// 메타데이터(카톡 링크 미리보기)와 본문이 같은 조회를 한 번만 하도록
const loadSharedTrip = cache(async (token: string) => {
  if (!TOKEN.test(token)) return null;
  return prisma.trip.findUnique({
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
          title: true,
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
});

// 링크 미리보기(카카오톡·iMessage)에 여행 이름·기간
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const trip = await loadSharedTrip((await params).token);
  const robots = { index: false, follow: false };
  if (!trip) return { title: "공유된 일정 · gotrip", robots };
  const title = `${trip.title} 일정 · gotrip`;
  const description = `${formatDayMarker(trip.startDate)} – ${formatDayMarker(trip.endDate)} · ${trip.days.length}일 (읽기 전용)`;
  return { title, description, robots, openGraph: { title, description, type: "website" } };
}

export default async function SharedTripPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trip = await loadSharedTrip(token);
  if (!trip) notFound();
  // 여행 중이면 오늘 Day 강조 (여행지 시간대 기준)
  const todayIdx = todayDayIndex(
    trip.days.map((d) => ({ date: d.date.toISOString() })) as Parameters<typeof todayDayIndex>[0],
    trip.timezone,
  );
  return <SharedTripView trip={trip} todayIdx={todayIdx} />;
}
