import { z } from "zod";

// 한 Trip의 Day들의 레이아웃을 한번에 기술.
// 각 Day 안에서 DayItem을 (placeId, 선택적 시간 필드와 함께) 순서대로 나열.
// 서버에서 이 구조를 받아 DayItem 테이블을 reconcile (CRUD 최소화 + 트랜잭션).
export const dayItemLayoutSchema = z.object({
  // 기존 DayItem 식별자. 새로 추가되는 경우 undefined.
  id: z.number().int().positive().optional(),
  // 새 항목의 화면 쪽 임시 id(음수). 서버가 만든 진짜 id 와 짝지어 돌려줘서, 저장 전에 이어서 보낸
  // 배치가 같은 항목을 또 만들지 않게 함.
  tempId: z.number().int().negative().optional(),
  placeId: z.number().int().positive(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  durationMin: z.number().int().min(0).max(24 * 60).optional().nullable(),
  memo: z.string().max(1000).optional().nullable(),
});

export const dayLayoutSchema = z.object({
  dayId: z.number().int().positive(),
  items: z.array(dayItemLayoutSchema).max(500),
});

export const tripLayoutSchema = z.object({
  days: z.array(dayLayoutSchema).max(366),
});

export type DayItemLayout = z.infer<typeof dayItemLayoutSchema>;
export type DayLayout = z.infer<typeof dayLayoutSchema>;
export type TripLayout = z.infer<typeof tripLayoutSchema>;
