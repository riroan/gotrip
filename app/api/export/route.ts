import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { serializeTrip, TRIP_DETAIL_INCLUDE } from "@/lib/serialize-trip";
import { rateLimitHit, rateLimitStatus } from "@/lib/rate-limit";

// GET /api/export — 내 여행 전체를 JSON 한 파일로 (백업·다른 앱으로 옮기기).
// 계정 정보(비밀번호·2FA 비밀)는 넣지 않고, 공유 링크 토큰도 뺌 (파일이 새도 공유 링크로 못 들어오게).
// 무거운 조회라 사용자당 10분에 5번.
export const GET = withUser(async (_req, userId) => {
  const key = `export:${userId}`;
  if (rateLimitStatus(key, 5).limited) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  rateLimitHit(key, 10 * 60 * 1000);
  const trips = await prisma.trip.findMany({
    where: { userId },
    orderBy: { startDate: "asc" },
    include: TRIP_DETAIL_INCLUDE,
  });
  const body = {
    app: "gotrip",
    version: 1,
    exportedAt: new Date().toISOString(),
    trips: trips.map((t) => ({ ...serializeTrip(t), shareToken: null })),
  };
  const date = body.exportedAt.slice(0, 10);
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="gotrip-backup-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
