import { z } from "zod";

export const placeCategory = z
  .enum(["food", "sight", "cafe", "stay", "etc"])
  .nullable();

// 사용자 링크는 http(s) 만 — javascript:/data: 등은 href 로 렌더되면 스크립트 실행 통로.
export const httpUrl = z
  .url({ protocol: /^https?$/, error: "http(s) 링크만 넣을 수 있어" })
  .max(500);

export const placeCreateSchema = z.object({
  tripId: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  // 빈 문자열은 API 에서 null 로 정규화 (transform 을 쓰면 생략된 필드까지 null 이 돼 PATCH 가 별명을 지움).
  alias: z.string().trim().max(100).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  lat: z.number().finite().gte(-90).lte(90).optional().nullable(),
  lng: z.number().finite().gte(-180).lte(180).optional().nullable(),
  category: placeCategory.optional(),
  link: httpUrl.optional().nullable().or(z.literal("").transform(() => null)),
  notes: z.string().max(5000).optional().nullable(),
  googlePlaceId: z.string().max(200).optional().nullable(),
  // 있으면 그 Day 끝에 일정으로도 넣음 — 장소 생성과 배치를 한 요청으로 (오프라인 대기열에서도 순서 보장)
  dayId: z.number().int().positive().optional().nullable(),
  // dayId 와 같이 — 그날 시간 순서에 맞는 자리에 넣음 (당일치기 코스)
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable(),
});

export const placeUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  // 빈 문자열은 API 에서 null 로 정규화 (transform 을 쓰면 생략된 필드까지 null 이 돼 PATCH 가 별명을 지움).
  alias: z.string().trim().max(100).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  lat: z.number().finite().gte(-90).lte(90).optional().nullable(),
  lng: z.number().finite().gte(-180).lte(180).optional().nullable(),
  category: placeCategory.optional(),
  link: httpUrl.optional().nullable().or(z.literal("").transform(() => null)),
  notes: z.string().max(5000).optional().nullable(),
  googlePlaceId: z.string().max(200).optional().nullable(),
});

export type PlaceCreateInput = z.infer<typeof placeCreateSchema>;
export type PlaceUpdateInput = z.infer<typeof placeUpdateSchema>;
