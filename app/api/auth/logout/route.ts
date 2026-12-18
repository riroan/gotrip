import { redirectTo } from "@/lib/redirect";
import { SESSION_COOKIE_NAME } from "@/lib/session";

// POST /api/auth/logout → 쿠키 제거 후 /login 리다이렉트
export async function POST() {
  const res = redirectTo("/login", 303);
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
