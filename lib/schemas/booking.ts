import { z } from "zod";

export const bookingKind = z.enum(["flight", "stay", "transport", "activity"]);
export type BookingKind = z.infer<typeof bookingKind>;

// startAt / endAt 은 "벽시계 시각"을 UTC 표기 ISO 로 받음 — 티켓에 적힌 현지 시각
// 14:00 → "…T14:00:00.000Z" (lib/booking-time.ts). 저장 시 Booking.localTime = true.
// endAt < startAt 검증은 클라이언트 (UX 가벼움).
export const bookingCreateSchema = z.object({
  tripId: z.number().int().positive(),
  kind: bookingKind,
  title: z.string().trim().min(1).max(200),
  startAt: z.string().datetime(),
  endAt: z.string().datetime().optional().nullable(),
  location: z.string().trim().max(300).optional().nullable(),
  code: z.string().trim().max(60).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export const bookingUpdateSchema = z.object({
  kind: bookingKind.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional().nullable(),
  location: z.string().trim().max(300).optional().nullable(),
  code: z.string().trim().max(60).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;
export type BookingUpdateInput = z.infer<typeof bookingUpdateSchema>;
