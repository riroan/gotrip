"use client";

// 여행 상세 데이터 — 조회 hook + 도메인별 mutation hook 모음 (구현은 ./trip-data/*).
// 기존 import 경로(@/lib/hooks/use-trip-data)를 그대로 쓰도록 여기서 다시 내보냄.
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "./use-hydrated";
import { adoptRendered, fetchTrip, tripKey, type TripDetail } from "./trip-data/core";

export {
  type TripDetail,
  type ChecklistInput,
  type BookingKind,
  type BookingInput,
  tripKey,
  tripMutationFns,
  makeOptimisticId,
  savedItemId,
  hideUntilSent,
  registerTripMutationDefaults,
  settleUnlessOffline,
  isBusy,
} from "./trip-data/core";
export * from "./trip-data/places";
export * from "./trip-data/schedule";
export * from "./trip-data/checklist";
export * from "./trip-data/bookings";
export * from "./trip-data/expenses";

export function useTripData(tripId: number, initial: TripDetail, renderedAt?: number) {
  const client = useQueryClient();
  // 이미 기기에 있던 여행은 initialData 를 무시함 — 방금 제목·날짜를 바꾸고 돌아왔는데 옛 화면이 남던 것
  useEffect(() => adoptRendered(client, tripId, initial, renderedAt), [client, tripId, initial, renderedAt]);
  // 위 effect 다음에 — 살아나자마자 다시 그릴 땐 이미 새 내용이라 옛 내용이 비치지 않음
  const hydrated = useHydrated();
  const { data } = useQuery({
    queryKey: tripKey(tripId),
    queryFn: ({ client }) => fetchTrip(client, tripId),
    initialData: initial,
    // 서버가 그린 시각으로 — 기본값(지금)이면 오프라인에서 서비스워커가 준 옛 화면 데이터가
    // 기기에 저장된(오프라인 기록이 반영된) 캐시보다 '새것'으로 취급돼, 다시 연 앱에서 방금 적은
    // 경비·일정이 안 보였음 (연결되면 전송은 되지만 날아간 줄 알고 또 적게 됨)
    initialDataUpdatedAt: renderedAt,
    staleTime: 1000 * 30,
  });
  // 느린 폰에선 화면이 살아나기 전에 기기 저장본이 먼저 읽힘 — 서버가 그린 것과 다르면 React 가 전부 버리고 다시 그렸음
  return { data: hydrated ? data : initial };
}
