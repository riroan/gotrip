import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";

// GET /api/places/recent?tripId= — 다른 여행에서 담았던 장소 (최근순, 같은 장소 중복 제거, 최대 40).
// 장소 추가 시트에서 검색어가 비었을 때 "지난 여행에서" 제안 — 재방문 도시에서 Google 검색 없이
// 바로 추가 (API 비용 0). 지역 필터는 클라이언트가 여행 범위로.
export async function GET(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const tripId = Number.parseInt(new URL(req.url).searchParams.get("tripId") ?? "", 10);
  if (!Number.isFinite(tripId)) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const rows = await prisma.place.findMany({
    where: { trip: { userId }, tripId: { not: tripId } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      name: true,
      alias: true,
      address: true,
      lat: true,
      lng: true,
      category: true,
      link: true,
      googlePlaceId: true,
      trip: { select: { title: true } },
    },
  });
  const seen = new Set<string>();
  const out = [];
  for (const r of rows) {
    const key = r.googlePlaceId ?? `${r.name}|${r.address ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...r, tripTitle: r.trip.title, trip: undefined });
    if (out.length >= 40) break;
  }
  return NextResponse.json(out);
}
