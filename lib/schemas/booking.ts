import { z } from "zod";

export const bookingKind = z.enum(["flight", "stay", "transport"]);
export type BookingKind = z.infer<typeof bookingKind>;

// startAt / endAt 은 ISO 문자열로 받음 (UTC). 클라이언트에서 Trip.timezone
// 적용해 화면에 표시. endAt < startAt 검증은 클라이언트 (UX 가벼움).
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
