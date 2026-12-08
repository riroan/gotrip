import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth-server";
import { pickItemsToImport } from "@/lib/checklist-import";

// POST /api/checklist/import { tripId } — 체크리스트가 있는 가장 최근의 다른 여행에서
// 항목을 복사 (체크 해제 상태, 원래 순서). 이미 있는 텍스트는 건너뜀.
// PackPoint 같은 준비물 앱처럼 "매번 처음부터 쓰지 않게".
const bodySchema = z.object({ tripId: z.number().int().positive() });

export async function POST(req: Request) {
  let userId: number;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { tripId } = parsed.data;

  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
    select: { id: true, checklists: { select: { text: true, category: true, order: true } } },
  });
  if (!trip) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const source = await prisma.trip.findFirst({
    where: { userId, id: { not: tripId }, checklists: { some: {} } },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: {
      title: true,
      checklists: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
        select: { text: true, category: true },
      },
    },
  });
  if (!source) return NextResponse.json({ error: "no_source" }, { status: 404 });

  const toAdd = pickItemsToImport(trip.checklists, source.checklists);
  const base = trip.checklists.reduce((m, c) => Math.max(m, c.order), -1) + 1;
  if (toAdd.length > 0) {
    await prisma.checklistItem.createMany({
      data: toAdd.map((it, i) => ({
        tripId,
        text: it.text,
        category: it.category,
        order: base + i,
      })),
    });
  }
  return NextResponse.json({ imported: toAdd.length, from: source.title });
}
