import { z } from "zod";
import { MAX_STAY_OPTIONS } from "@/lib/stay-options";

const money = z.number().finite().min(0).max(1e10);

export const stayOptionSchema = z.object({
  id: z.string().min(1).max(20),
  name: z.string().trim().min(1).max(100),
  link: z.string().trim().max(1000).regex(/^https?:\/\//i).nullable().optional(),
  area: z.string().trim().max(100).nullable().optional(),
  walkMin: z.number().int().min(0).max(120).nullable().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  per: z.enum(["night", "month", "total"]),
  rent: money,
  // per=total 일 때 몇 박 값인지 — 남은 밤이 줄면 그만큼만 셈
  nights: z.number().int().min(1).max(400).nullable().optional(),
  // 관리비·수도광열비 — 집세와 같은 단위로
  utility: money.nullable().optional(),
  // 청소비·계약금·수수료 — 한 번만
  once: money.nullable().optional(),
  // 돌려받는 돈 — 합계에 안 넣음
  deposit: money.nullable().optional(),
  has: z.array(z.string().max(20)).max(12).optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const stayOptionsSchema = z.array(stayOptionSchema).max(MAX_STAY_OPTIONS);
export type StayOption = z.infer<typeof stayOptionSchema>;
