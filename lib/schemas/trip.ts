import { z } from "zod";
import { isValidTimeZone } from "@/lib/timezone";

// 공용 Trip 입력 스키마. Server Action / Route Handler 어디서든 재사용.
// date는 문자열(YYYY-MM-DD)로 받아 UTC 자정으로 해석. timezone 필드로 현지 시간 표시 조정.

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 형식이어야 함");

const tripBase = z.object({
  title: z.string().trim().min(1, "제목을 입력해줘").max(100),
  startDate: dateString,
  endDate: dateString,
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimeZone, "시간대를 목록에서 골라줘 (예: Asia/Tokyo)")
    .default("Asia/Seoul"),
  notes: z.string().max(5000).optional().nullable(),
  coverColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "#RRGGBB 형식이어야 함")
    .optional()
    .nullable(),
});

const dateOrder = (v: { startDate: string; endDate: string }) =>
  v.startDate <= v.endDate;

export const tripCreateSchema = tripBase.refine(dateOrder, {
  message: "종료일이 시작일보다 빠를 수 없어",
  path: ["endDate"],
});

// update는 모든 필드 optional + id 필수. partial() 대신 새 object 로.
// refinement는 startDate·endDate 둘 다 있을 때만 적용.
export const tripUpdateSchema = z
  .object({
    id: z.number().int().positive(),
    title: tripBase.shape.title.optional(),
    startDate: tripBase.shape.startDate.optional(),
    endDate: tripBase.shape.endDate.optional(),
    timezone: tripBase.shape.timezone.optional(),
    notes: tripBase.shape.notes,
    coverColor: tripBase.shape.coverColor,
  })
  .refine(
    (v) => !(v.startDate && v.endDate) || v.startDate <= v.endDate,
    { message: "종료일이 시작일보다 빠를 수 없어", path: ["endDate"] },
  );

export type TripCreateInput = z.infer<typeof tripCreateSchema>;
export type TripUpdateInput = z.infer<typeof tripUpdateSchema>;

// YYYY-MM-DD 문자열을 UTC 자정 Date 로.
export function parseDateUtc(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

// 시작·종료(포함)로 Day 0-based 개수 계산.
// ex) 2026-04-28 ~ 2026-05-01 → 4일 (4박 3일이 아니라 4개 Day)
export function dayCountInclusive(startISO: string, endISO: string): number {
  const start = parseDateUtc(startISO).getTime();
  const end = parseDateUtc(endISO).getTime();
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diff + 1;
}

// 최대 계획 가능 일수 (Day 행 생성 상한)
export const MAX_TRIP_DAYS = 365;

// YYYY-MM-DD + n일 → UTC 자정 Date (Day.date 계산용)
export function addDaysUtc(startISO: string, n: number): Date {
  const d = parseDateUtc(startISO);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}
