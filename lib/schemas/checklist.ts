import { z } from "zod";

export const checklistCreateSchema = z.object({
  tripId: z.number().int().positive(),
  text: z.string().trim().min(1).max(200),
  category: z.string().trim().max(40).optional().nullable(),
});

export const checklistUpdateSchema = z.object({
  text: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().max(40).optional().nullable(),
  done: z.boolean().optional(),
});

export type ChecklistCreateInput = z.infer<typeof checklistCreateSchema>;
export type ChecklistUpdateInput = z.infer<typeof checklistUpdateSchema>;
