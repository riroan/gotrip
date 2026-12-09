import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser, idParam, notFound, type IdCtx } from "@/lib/api";

// POST /api/trips/[id]/share — 읽기 전용 공유 링크 켜기 (이미 있으면 그대로). DELETE — 끄기(링크 무효).
// 토큰: 24바이트 랜덤(base64url 32자) — 추측·열거 불가.
export const POST = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const trip = await prisma.trip.findFirst({ where: { id, userId }, select: { shareToken: true } });
  if (!trip) throw notFound();
  const token = trip.shareToken ?? randomBytes(24).toString("base64url");
  if (!trip.shareToken) await prisma.trip.update({ where: { id }, data: { shareToken: token } });
  return NextResponse.json({ token });
});

export const DELETE = withUser<IdCtx>(async (_req, userId, ctx) => {
  const id = await idParam(ctx);
  const res = await prisma.trip.updateMany({ where: { id, userId }, data: { shareToken: null } });
  if (res.count === 0) throw notFound();
  return NextResponse.json({ ok: true });
});
