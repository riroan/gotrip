// 트립 리스트 / 상세 데이터 훅. 웹 lib/hooks/use-trip-data.ts 의 RN 포트.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export type CreateTripInput = {
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  timezone: string;
  coverColor?: string | null;
};

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTripInput) =>
      api<TripSummary>("/api/trips", { method: "POST", body: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripsKey });
    },
  });
}
