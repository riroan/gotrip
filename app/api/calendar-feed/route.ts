import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser } from "@/lib/api";

// 캘린더 구독 주소 — GET 지금 상태, POST 켜기(이미 있으면 그대로), DELETE 끄기(주소 무효).
export const GET = withUser(async (_req, userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { calendarToken: true } });
  return NextResponse.json({ token: user?.calendarToken ?? null }, { headers: { "Cache-Control": "private, no-store" } });
});

export const POST = withUser(async (_req, userId) => {
  // 두 기기에서 동시에 켜도 먼저 만든 주소가 남게 — 비어 있을 때만 씀
  await prisma.user.updateMany({
    where: { id: userId, calendarToken: null },
    data: { calendarToken: randomBytes(24).toString("base64url") },
  });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { calendarToken: true } });
  return NextResponse.json({ token: user.calendarToken });
});

export const DELETE = withUser(async (_req, userId) => {
  await prisma.user.update({ where: { id: userId }, data: { calendarToken: null } });
  return NextResponse.json({ ok: true });
});
