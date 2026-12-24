"use client";

import { useTripMutation, useUndoDelete } from "./mutation-hooks";
import { makeOptimisticId, type TripDetail } from "./core";

type Booking = TripDetail["bookings"][number];

const byStart = (a: Booking, b: Booking) => a.startAt.localeCompare(b.startAt);
const withoutBooking = (trip: TripDetail, id: number): TripDetail => ({
  ...trip,
  bookings: trip.bookings.filter((b) => b.id !== id),
});

export function useCreateBooking(tripId: number) {
  return useTripMutation("createBooking", tripId, {
    errorTitle: "예약 추가 실패",
    optimistic: (trip, input) => ({
      ...trip,
      bookings: [
        ...trip.bookings,
        {
          id: input.tempId ?? makeOptimisticId(),
          kind: input.kind,
          title: input.title,
          startAt: input.startAt,
          endAt: input.endAt ?? null,
          localTime: true,
          location: input.location ?? null,
          code: input.code ?? null,
          notes: input.notes ?? null,
        },
      ].sort(byStart),
    }),
  });
}

export function useUpdateBooking(tripId: number) {
  return useTripMutation("updateBooking", tripId, {
    errorTitle: "예약 저장 실패",
    optimistic: (trip, { id, ...patch }) => ({
      ...trip,
      bookings: trip.bookings
        .map((b) => (b.id === id ? { ...b, ...patch, ...(patch.startAt ? { localTime: true } : {}) } : b))
        .sort(byStart),
    }),
  });
}

export function useDeleteBooking(tripId: number) {
  return useTripMutation("deleteBooking", tripId, {
    errorTitle: "삭제 실패",
    optimistic: withoutBooking,
  });
}

const bookingUndo = {
  find: (trip: TripDetail, id: number) => trip.bookings.find((b) => b.id === id),
  remove: withoutBooking,
  restore: (cur: TripDetail, removed: Booking): TripDetail => ({
    ...cur,
    bookings: [...cur.bookings, removed].sort(byStart),
  }),
  title: (label: string) => `"${label}" 삭제됨`,
};

export function useDeleteBookingWithUndo(tripId: number) {
  const commit = useDeleteBooking(tripId).mutate;
  return useUndoDelete(tripId, { ...bookingUndo, commit });
}
