import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/session";

// POST /api/auth/logout → 쿠키 제거. 기기에 남은 데이터 삭제·이동은 부른 쪽(설정 화면)이.
export async function POST(req: Request) {
  // proxy 가 이 경로를 건너뛰어서 여기서 확인 — 다른 사이트의 폼이 로그아웃시키지 못하게
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "bad_origin" }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
