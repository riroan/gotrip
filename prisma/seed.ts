// 최초 관리자 계정 시드. 운영/개발 공통.
// .env (개발) 또는 k8s Secret (운영)에서 ADMIN_EMAIL, ADMIN_PASSWORD 읽어서 upsert.
// 이미 같은 email 계정 있으면 비밀번호만 갱신 (dev 편의).
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import bcrypt from "bcryptjs";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL 환경변수 누락.");

  const adapter = new PrismaMariaDb(url);
  const prisma = new PrismaClient({ adapter });

  try {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      throw new Error("ADMIN_EMAIL / ADMIN_PASSWORD 환경변수 필요.");
    }
    if (password.length < 8) {
      throw new Error("ADMIN_PASSWORD 는 최소 8자 이상이어야 함.");
    }

    const hash = await bcrypt.hash(password, 12);

    const user = await prisma.user.upsert({
      where: { email },
      // 비밀번호 재설정 = 기존 로그인(다른 기기 포함) 모두 무효화
      // 2단계 인증도 끔 — 인증 앱을 잃어버렸을 때의 복구 경로
      update: { password: hash, sessionVersion: { increment: 1 }, totpSecret: null, totpPendingSecret: null },
      create: { email, password: hash },
    });

    console.log(`✓ user upserted: ${user.email} (id=${user.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
