import { notFound } from "next/navigation";
import { getTripById } from "../actions";
import { TripDetailClient } from "./trip-detail";
import { serializeTrip } from "@/lib/serialize-trip";
import { todayDayIndex, parseTripTab } from "@/lib/trip-helpers";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string; tab?: string; record?: string; amount?: string | string[]; memo?: string | string[]; cash?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tripId = Number.parseInt(id, 10);
  if (!Number.isFinite(tripId)) notFound();

  const trip = await getTripById(tripId);
  if (!trip) notFound();

  const serialized = serializeTrip(trip);

  const flash = sp.created === "1" ? "created" : sp.updated === "1" ? "updated" : null;

  // 시작 탭: URL ?tab= (탭 전환 시 replaceState 로 기록) > 여행 기간이면 Today > Plan.
  // TripIt·Wanderlog 처럼 여행 중에는 앱을 열자마자 "오늘" 이 보이게.
  // 홈 카드의 '경비 기록' 바로가기 (?record=1) — 경비 탭 금액 칸에 바로 커서
  // 단축어가 붙인 금액·메모(?amount=540&memo=로손)는 채워만 두고, 저장은 직접 눌러야 함
  const text = (v: string | string[] | undefined, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const record = sp.record === "1" ? { amount: text(sp.amount, 30), memo: text(sp.memo, 200), cash: sp.cash === "1" } : null;
  const initialTab =
    (record ? "expense" : null) ??
    parseTripTab(sp.tab) ??
    (todayDayIndex(serialized.days, serialized.timezone) >= 0 ? "today" : "plan");

  return (
    <TripDetailClient initial={serialized} renderedAt={serverNow()} flash={flash} initialTab={initialTab} record={record} />
  );
}

// 서버 컴포넌트는 요청마다 한 번 그려짐 — 이 화면 데이터를 만든 시각 (클라이언트 캐시와 신선도 비교용)
function serverNow() {
  return Date.now();
}
