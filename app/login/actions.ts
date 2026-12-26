"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { signSession } from "@/lib/auth";
import { authenticate } from "@/lib/authenticate";
import { isSafeInternalPath } from "@/lib/gate";
import { setSessionCookie } from "@/lib/session-cookie";

// needCode: 비밀번호는 맞았고 2단계 인증 코드가 필요 → 폼이 코드 칸을 보여줌
export type LoginState = { error: string | null; needCode?: boolean; /** 브라우저가 직접 옮겨 갈 주소 */ go?: string };

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
  code: z.string().max(20).optional(),
});

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
    code: formData.get("code") || undefined,
  });
  if (!parsed.success) {
    return { error: "이메일과 비밀번호를 확인해줘." };
  }

  const { email, password, next, code } = parsed.data;

  const auth = await authenticate(email, password, code);
  if (!auth.ok) {
    if (auth.reason === "limited") {
      const minutes = Math.max(1, Math.ceil(auth.retryAfterMs / 60_000));
      return { error: `로그인 시도가 너무 많아. ${minutes}분 뒤에 다시 해줘.` };
    }
    if (auth.reason === "bad_password") return { error: "이메일 또는 비밀번호가 맞지 않아." };
    // 2단계 인증: 코드가 없으면 코드 칸을 띄움
    return { error: auth.reason === "bad_code" ? "인증 코드가 맞지 않아. 방금 쓴 코드라면 새 코드가 뜬 뒤에 넣어줘." : null, needCode: true };
  }
  const { user } = auth;

  const token = await signSession({ sub: String(user.id), email: user.email, ver: user.sessionVersion });
  await setSessionCookie(token);

  // next 경로 open-redirect 방지: 내부 경로 (/ 로 시작, //로 시작 안 함)만 허용
  const target = isSafeInternalPath(next) ? next! : "/";
  // /go/… 는 다시 여행 화면으로 넘기는 주소 — 여기서 redirect 하면 Next 가 끝까지 따라가 그려 주고 주소창은 /go/… 에 남아,
  // 공유한 장소(?spot=1)·금액(?record=1)을 화면이 못 읽었음
  if (target.startsWith("/go/")) return { error: null, go: target };
  redirect(target);
}
