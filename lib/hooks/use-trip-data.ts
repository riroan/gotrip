"use client";

// 여행 상세 데이터 — 조회 hook + 도메인별 mutation hook 모음 (구현은 ./trip-data/*).
// 기존 import 경로(@/lib/hooks/use-trip-data)를 그대로 쓰도록 여기서 다시 내보냄.
import { useQuery } from "@tanstack/react-query";
import { apiJson, tripKey, type TripDetail } from "./trip-data/core";

export {
  type TripDetail,
  type ChecklistInput,
  type BookingKind,
  type BookingInput,
  tripKey,
  tripMutationFns,
  registerTripMutationDefaults,
  settleUnlessOffline,
  isBusy,
} from "./trip-data/core";
export * from "./trip-data/places";
export * from "./trip-data/schedule";
export * from "./trip-data/checklist";
export * from "./trip-data/bookings";
export * from "./trip-data/expenses";

export function useTripData(tripId: number, initial: TripDetail) {
  return useQuery({
    queryKey: tripKey(tripId),
    queryFn: () => apiJson<TripDetail>(`/api/trips/${tripId}`),
    initialData: initial,
    staleTime: 1000 * 30,
  });
}
