import { redirectTo } from "@/lib/redirect";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { tripStatus } from "@/lib/trip-helpers";

// /go/record · /go/today · /go/buy · /go/spot — 진행 중 여행의 그 화면으로 바로 (홈 화면 아이콘 길게 누르기
// 메뉴(안드로이드 manifest shortcuts)·아이폰 단축어 앱용). 진행 중 여행이 딱 하나가 아니면 홈으로.
const TARGET: Record<string, string> = { record: "?record=1", today: "?tab=today", buy: "?tab=checklist", spot: "?spot=1" };

// 경비 기록에 미리 채울 값 — 단축어 자동화가 붙여 보냄 (/go/record?amount=540&memo=로손&cash=1)
// 구글 지도 등에서 공유한 장소도 (/go/spot?url=https://maps.app.goo.gl/…) — 안드로이드 공유 목록(manifest share_target)·아이폰 단축어
const FILL: Record<string, { keys: string[]; max: number }> = {
  record: { keys: ["amount", "memo", "cash"], max: 200 },
  spot: { keys: ["title", "text", "url"], max: 2000 },
};

export async function GET(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action === "current") return currentTrip();
  const suffix = TARGET[action];
  if (!suffix) return redirectTo("/");
  const given = new URL(req.url).searchParams;
  const fill = new URLSearchParams();
  const { keys, max } = FILL[action] ?? { keys: [], max: 0 };
  for (const k of keys) if (given.get(k)) fill.set(k, given.get(k)!.slice(0, max));
  const extra = fill.size > 0 ? fill.toString() : "";
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return redirectTo(`/login?next=${encodeURIComponent(`/go/${action}${extra && `?${extra}`}`)}`);
  }
  // 갈 곳은 떠나기 전에 더 많이 모음 — 진행 중이 아니면 가장 가까운 다음 여행에
  const trip = action === "spot" ? await spotTrip(userId) : await ongoingTrip(userId);
  if (!trip) return redirectTo("/");
  return redirectTo(`/trips/${trip.id}${suffix}${extra && `&${extra}`}`);
}

/** 진행 중 여행이 딱 하나면 그 여행 */
async function ongoingTrip(userId: number) {
  const trips = await prisma.trip.findMany({ where: { userId }, select: { id: true, startDate: true, endDate: true, timezone: true } });
  const ongoing = trips.filter((t) => tripStatus(t.startDate, t.endDate, t.timezone).kind === "ongoing");
  return ongoing.length === 1 ? ongoing[0] : null;
}

/** 장소를 담을 여행 — 진행 중(겹치면 나중에 시작한 것), 없으면 곧 떠날 것 중 제일 이른 것. 창에 여행 이름을 보여 줌 */
async function spotTrip(userId: number) {
  const trips = await prisma.trip.findMany({ where: { userId }, select: { id: true, startDate: true, endDate: true, timezone: true }, orderBy: { startDate: "asc" } });
  const are = (kind: string) => trips.filter((t) => tripStatus(t.startDate, t.endDate, t.timezone).kind === kind);
  return are("ongoing").at(-1) ?? are("upcoming")[0] ?? null;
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
