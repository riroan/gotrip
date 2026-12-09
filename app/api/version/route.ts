import { NextResponse } from "next/server";

// 현재 서버에 떠 있는 빌드 ID. 클라이언트가 자기 번들의 ID 와 비교해 새 배포를 감지.
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    { build: process.env.APP_BUILD_ID ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
