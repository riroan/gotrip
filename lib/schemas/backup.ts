// 백업 파일(/api/export, version 1) 되살리기용 검증. 내보낸 모양 그대로 받되 길이·개수 상한을 둠
// — 상한은 저장할 때(다른 스키마)보다 작으면 안 됨. 한 칸만 넘쳐도 파일 전체가 거부됨.
// (조작된 파일로 DB 를 부풀리지 못하게). id 들은 파일 안의 연결(일정 ↔ 장소)에만 쓰고 새로 매김.
import { z } from "zod";
import { stayOptionsSchema } from "./stay-option";
import { isRealDate } from "@/lib/day-count";
import { isValidTimeZone } from "@/lib/timezone";

const iso = z.string().max(40);
const day = z.string().max(40).regex(/^\d{4}-\d{2}-\d{2}/).refine(isRealDate);
const str = (n: number) => z.string().max(n);
const optStr = (n: number) => z.string().max(n).nullable().optional();

const place = z.object({
  id: z.number().int(),
  name: z.string().trim().min(1).max(200),
  alias: optStr(100),
  address: optStr(500),
  lat: z.number().finite().gte(-90).lte(90).nullable().optional(),
  lng: z.number().finite().gte(-180).lte(180).nullable().optional(),
  category: optStr(20),
  link: optStr(500),
  notes: optStr(5000),
  googlePlaceId: optStr(200),
});

const trip = z.object({
  title: z.string().trim().min(1).max(100),
  startDate: day,
  endDate: day,
  // 여행 폼과 같은 규칙 — 조작된 파일로 잘못된 시간대(Intl 오류)·이상한 CSS 값이 들어오지 않게
  timezone: str(64).refine(isValidTimeZone),
  coverColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  budgetAmount: z.number().finite().nonnegative().nullable().optional(),
  budgetCurrency: z.string().regex(/^[A-Za-z]{3}$/).nullable().optional(),
  budgetPlan: z.record(z.string().max(20), z.number().finite().nonnegative().max(1e12)).nullable().optional(),
  // 형식이 어긋나면 후보만 버리고 나머지는 되살림
  stayOptions: stayOptionsSchema.nullable().optional().catch(null),
  walletCashIn: z.number().finite().nullable().optional(),
  notes: optStr(20000),
  days: z
    .array(
      z.object({
        date: day,
        title: optStr(60),
        notes: optStr(5000),
        items: z
          .array(
            z.object({
              placeId: z.number().int(),
              startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
              durationMin: z.number().int().min(0).max(24 * 60).nullable().optional(),
              memo: optStr(2000),
              visitedAt: iso.nullable().optional(),
              rating: z.number().int().min(1).max(5).nullable().optional(),
            }),
          )
          .max(500),
      }),
    )
    .max(366),
  places: z.array(place).max(2000),
  checklists: z
    .array(z.object({ text: str(200).min(1), category: optStr(40), done: z.boolean(), order: z.number().int().optional() }))
    .max(1000),
  bookings: z
    .array(
      z.object({
        kind: z.enum(["flight", "stay", "transport", "activity"]),
        title: str(200).min(1),
        startAt: iso,
        endAt: iso.nullable().optional(),
        localTime: z.boolean().optional(),
        location: optStr(500),
        code: optStr(100),
        notes: optStr(5000),
      }),
    )
    .max(500),
  expenses: z
    .array(
      z.object({
        amount: z.number().finite().nonnegative().max(1e12),
        currency: z.string().regex(/^[A-Za-z]{3}$/),
        category: optStr(20),
        memo: optStr(200),
        cash: z.boolean().optional(),
        spentOn: day,
      }),
    )
    .max(10000),
});

export const backupSchema = z.object({
  app: z.literal("gotrip"),
  version: z.literal(1),
  trips: z.array(trip.refine((t) => t.startDate.slice(0, 10) <= t.endDate.slice(0, 10))).min(1).max(100),
});

export type BackupTrip = z.infer<typeof trip>;
