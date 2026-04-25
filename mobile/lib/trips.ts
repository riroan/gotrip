// 트립 리스트 / 상세 데이터 훅. 웹 lib/hooks/use-trip-data.ts 의 RN 포트.
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export type TripSummary = {
  id: number;
  title: string;
  startDate: string; // ISO
  endDate: string; // ISO
  coverColor: string | null;
  timezone: string;
  placesCount: number;
};

export const tripsKey = ["trips"] as const;

export function useTrips() {
  return useQuery({
    queryKey: tripsKey,
    queryFn: () => api<TripSummary[]>("/api/trips"),
    staleTime: 30_000,
  });
}
