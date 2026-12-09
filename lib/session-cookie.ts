// 세션 쿠키 굽기/지우기 — 로그인·로그아웃·비밀번호 변경이 같은 옵션을 쓰도록.
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SEC } from "@/lib/session";

const base = {
  name: SESSION_COOKIE_NAME,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export async function setSessionCookie(token: string) {
  (await cookies()).set({ ...base, value: token, maxAge: SESSION_MAX_AGE_SEC });
}

export async function clearSessionCookie() {
  (await cookies()).set({ ...base, value: "", maxAge: 0 });
}
