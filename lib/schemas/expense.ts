import { z } from "zod";
import { isRealDate } from "@/lib/day-count";

export const expenseCategory = z.enum(["food", "transport", "shopping", "stay", "sight", "living", "etc"]);

export const expenseCreateSchema = z.object({
  tripId: z.number().int().positive(),
  amount: z.number().finite().positive().max(1e9),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "통화 코드는 3글자 (예: JPY)"),
  category: expenseCategory.optional().nullable(),
  memo: z.string().trim().max(200).optional().nullable(),
  cash: z.boolean().optional(),
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate),
});

export type ExpenseCreateInput = z.infer<typeof expenseCreateSchema>;

export const expenseUpdateSchema = expenseCreateSchema.omit({ tripId: true }).partial();
export type ExpenseUpdateInput = z.infer<typeof expenseUpdateSchema>;
