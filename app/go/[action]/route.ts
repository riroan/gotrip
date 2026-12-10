import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { tripStatus } from "@/lib/trip-helpers";

// /go/record · /go/today · /go/buy — 진행 중 여행의 그 화면으로 바로 (홈 화면 아이콘 길게 누르기
// 메뉴(안드로이드 manifest shortcuts)·아이폰 단축어 앱용). 진행 중 여행이 딱 하나가 아니면 홈으로.
const TARGET: Record<string, string> = { record: "?record=1", today: "?tab=today", buy: "?tab=checklist" };

export async function GET(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  const suffix = TARGET[action];
  const home = new URL("/", req.url);
  if (!suffix) return NextResponse.redirect(home);
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/go/${action}`)}`, req.url));
  }
  const trips = await prisma.trip.findMany({ where: { userId }, select: { id: true, startDate: true, endDate: true, timezone: true } });
  const ongoing = trips.filter((t) => tripStatus(t.startDate, t.endDate, t.timezone).kind === "ongoing");
  if (ongoing.length !== 1) return NextResponse.redirect(home);
  return NextResponse.redirect(new URL(`/trips/${ongoing[0].id}${suffix}`, req.url));
}
