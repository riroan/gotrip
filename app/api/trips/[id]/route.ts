import { z } from "zod";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { withUser, idParam, parseBody, notFound, map, type IdCtx } from "@/lib/api";
import { serializeTrip, TRIP_DETAIL_INCLUDE } from "@/lib/serialize-trip";
import { expenseCategory } from "@/lib/schemas/expense";
import { stayOptionsSchema } from "@/lib/schemas/stay-option";
import { isValidTimeZone } from "@/lib/timezone";

// GET /api/trips/[id] — client refetch 용 JSON.
// 서버 컴포넌트가 초기 로드하고, 드래그·편집 후 invalidate 로 재조회.
export const GET = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const trip = await prisma.trip.findFirst({ where: { id, userId }, include: TRIP_DETAIL_INCLUDE });
  if (!trip) throw notFound();
  return NextResponse.json(serializeTrip(trip));
});

// PATCH /api/trips/[id] { notes } / { budgetAmount, budgetCurrency } / { walletCashIn } — 여행 메모·예산·지갑
// (제목·기간 등은 편집 화면의 서버 액션). 보낸 필드만 바꿈.
const patchSchema = z.object({
  notes: z.string().max(5000).nullable().optional(),
  budgetAmount: z.number().positive().max(1e12).nullable().optional(),
  budgetCurrency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  budgetPlan: z.partialRecord(expenseCategory, z.number().min(0).max(1e12)).nullable().optional(),
  stayOptions: stayOptionsSchema.nullable().optional(),
  walletCashIn: z.number().min(0).max(1e12).nullable().optional(),
  // 헤더의 "시간대 바꾸기" 한 번 탭 (제목은 일본인데 시간대가 한국일 때)
  timezone: z.string().max(64).refine(isValidTimeZone).optional(),
});

export const PATCH = withUser<IdCtx>(async (req, userId, ctx) => {
  const id = await idParam(ctx);
  const body = await parseBody(req, patchSchema);
  const res = await prisma.trip.updateMany({
    where: { id, userId },
    data: {
      notes: map(body.notes, (n) => n?.trim() || null),
      budgetAmount: body.budgetAmount,
      budgetCurrency: body.budgetCurrency,
      // 예전 앱이 총액만 바꾸면 항목 합과 어긋남 → 항목은 비움
      budgetPlan: map(body.budgetPlan === undefined && body.budgetAmount !== undefined ? null : body.budgetPlan, (p) => (p && Object.keys(p).length ? JSON.stringify(p) : null)),
      stayOptions: map(body.stayOptions, (v) => (v?.length ? JSON.stringify(v) : null)),
      walletCashIn: body.walletCashIn,
      timezone: body.timezone,
    },
  });
  if (res.count === 0) throw notFound();
  if (body.timezone) revalidatePath("/");
  return NextResponse.json({ ok: true });
});

// DELETE /api/trips/[id] — 트립 삭제. Day / DayItem / Place 등 cascade 삭제.
export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const result = await prisma.trip.deleteMany({ where: { id, userId } });
  if (result.count === 0) throw notFound();
  revalidatePath("/");
  return new Response(null, { status: 204 });
});
