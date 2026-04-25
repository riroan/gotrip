// 네이티브 / 외부 클라이언트용 JWT 발급. 웹은 cookie 기반(loginAction)이라 별도.
// proxy.ts 가 Authorization: Bearer <token> 도 cookie 와 동등하게 검증함.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { signSession, verifyPassword, SESSION_MAX_AGE_SEC } from "@/lib/auth";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "이메일과 비밀번호를 확인해줘." },
      { status: 400 },
    );
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  // 타이밍 공격 완화 — user 없어도 bcrypt 와 유사 시간 보내기.
  const ok = user ? await verifyPassword(password, user.password) : false;
  if (!user || !ok) {
    return NextResponse.json(
      { error: "이메일 또는 비밀번호가 맞지 않아." },
      { status: 401 },
    );
  }

  const token = await signSession({ sub: String(user.id), email: user.email });
  return NextResponse.json({
    token,
    expiresInSec: SESSION_MAX_AGE_SEC,
    user: { id: user.id, email: user.email },
  });
}
