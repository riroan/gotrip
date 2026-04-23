import { z } from "zod";

export const placeCategory = z
  .enum(["food", "sight", "cafe", "stay", "etc"])
  .nullable();

export const placeCreateSchema = z.object({
  tripId: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  address: z.string().max(500).optional().nullable(),
  lat: z.number().finite().gte(-90).lte(90).optional().nullable(),
  lng: z.number().finite().gte(-180).lte(180).optional().nullable(),
  category: placeCategory.optional(),
  link: z.url("URL 형식이 아님").max(500).optional().nullable().or(z.literal("").transform(() => null)),
  notes: z.string().max(5000).optional().nullable(),
  googlePlaceId: z.string().max(200).optional().nullable(),
});

export const placeUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  address: z.string().max(500).optional().nullable(),
  lat: z.number().finite().gte(-90).lte(90).optional().nullable(),
  lng: z.number().finite().gte(-180).lte(180).optional().nullable(),
  category: placeCategory.optional(),
  link: z.url().max(500).optional().nullable().or(z.literal("").transform(() => null)),
  notes: z.string().max(5000).optional().nullable(),
  googlePlaceId: z.string().max(200).optional().nullable(),
});

export type PlaceCreateInput = z.infer<typeof placeCreateSchema>;
export type PlaceUpdateInput = z.infer<typeof placeUpdateSchema>;
