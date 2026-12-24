// 같은 표(idempotency-key)로 온 만들기 요청은 한 번만 — 앱이 답을 못 받고 다시 보내면 처음 만든 걸 그대로 돌려줌.
import { NextResponse } from "next/server";
import { ApiError, withUser } from "@/lib/api";
import { prisma } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";

const KEEP_MS = 14 * 86_400_000; // 앱 대기열 보관(7일)보다 넉넉히
const STUCK_MS = 60_000; // 처리하다 서버가 죽은 것으로 봄

export const withUserOnce = (handler: (req: Request, userId: number) => Promise<Response>) =>
  withUser(async (req, userId) => {
    const key = req.headers.get("idempotency-key");
    if (!key || !/^[\w-]{8,64}$/.test(key)) return handler(req, userId);
    const id = { userId_key: { userId, key } };
    try {
      await prisma.onceKey.create({ data: { userId, key } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      const before = await prisma.onceKey.findUnique({ where: id });
      if (before?.result != null) return NextResponse.json(before.result);
      // 첫 요청이 아직 처리 중 — 앱은 503 이면 조금 뒤 다시 보냄
      if (!before || Date.now() - before.createdAt.getTime() < STUCK_MS) throw new ApiError(503, "in_progress");
      await prisma.onceKey.update({ where: id, data: { createdAt: new Date() } });
    }
    let res: Response;
    try {
      res = await handler(req, userId);
    } catch (e) {
      // 못 만들었으면(잘못된 값 등) 표도 되돌려 다시 보낼 수 있게
      await prisma.onceKey.deleteMany({ where: { userId, key } });
      throw e;
    }
    await prisma.onceKey.update({ where: id, data: { result: (await res.clone().json()) as Prisma.InputJsonValue } });
    await prisma.onceKey.deleteMany({ where: { userId, createdAt: { lt: new Date(Date.now() - KEEP_MS) } } });
    return res;
  });
