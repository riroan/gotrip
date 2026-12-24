import { redirectTo } from "@/lib/redirect";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { tripStatus } from "@/lib/trip-helpers";

// /go/record · /go/today · /go/buy — 진행 중 여행의 그 화면으로 바로 (홈 화면 아이콘 길게 누르기
// 메뉴(안드로이드 manifest shortcuts)·아이폰 단축어 앱용). 진행 중 여행이 딱 하나가 아니면 홈으로.
const TARGET: Record<string, string> = { record: "?record=1", today: "?tab=today", buy: "?tab=checklist" };

// 경비 기록에 미리 채울 값 — 단축어 자동화가 붙여 보냄 (/go/record?amount=540&memo=로손&cash=1)
const FILL = ["amount", "memo", "cash"];

export async function GET(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action === "current") return currentTrip();
  const suffix = TARGET[action];
  if (!suffix) return redirectTo("/");
  const given = new URL(req.url).searchParams;
  const fill = new URLSearchParams();
  if (action === "record") for (const k of FILL) if (given.get(k)) fill.set(k, given.get(k)!.slice(0, 200));
  const extra = fill.size > 0 ? fill.toString() : "";
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return redirectTo(`/login?next=${encodeURIComponent(`/go/${action}${extra && `?${extra}`}`)}`);
  }
  const trip = await ongoingTrip(userId);
  if (!trip) return redirectTo("/");
  return redirectTo(`/trips/${trip.id}${suffix}${extra && `&${extra}`}`);
}

/** 진행 중 여행이 딱 하나면 그 여행 */
async function ongoingTrip(userId: number) {
  const trips = await prisma.trip.findMany({ where: { userId }, select: { id: true, startDate: true, endDate: true, timezone: true } });
  const ongoing = trips.filter((t) => tripStatus(t.startDate, t.endDate, t.timezone).kind === "ongoing");
  return ongoing.length === 1 ? ongoing[0] : null;
}

/** /go/current — 서비스 워커(public/sw.js)가 기억해 뒀다가, 신호 없이 앱을 켜도 홈이 아니라 이 여행으로 엶 */
async function currentTrip() {
  const headers = { "cache-control": "private, no-store" };
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return Response.json(null, { status: 401, headers });
  }
  const trip = await ongoingTrip(userId);
  return Response.json(trip && { path: `/trips/${trip.id}`, last: trip.endDate.toISOString().slice(0, 10), timezone: trip.timezone }, { headers });
}
