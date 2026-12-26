"use client";

import { safeAction } from "@/lib/safe-action";
import { useActionState, useState } from "react";
import { loginAction, type LoginState } from "./actions";
import { Button, Input, Label } from "@/components/ui";

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const [showPw, setShowPw] = useState(false);
  // 제어 입력 — React 19 는 액션이 끝나면 비제어 폼을 비워서, 비밀번호가 틀려도 이메일까지 지워졌음.
  // 이메일은 남기고 비밀번호만 비움 (일반적인 로그인 화면 동작).
  const [email, setEmail] = useState("");
  // 비밀번호도 제어 — 2단계 인증 코드를 물을 때 다시 입력하지 않게. 비밀번호가 틀렸을 때만 비움.
  const [password, setPassword] = useState("");
  const [state, formAction, pending] = useActionState(
    async (prev: LoginState, fd: FormData) => {
      const result = await safeAction(prev, () => loginAction(prev, fd));
      if (result.go) {
        window.location.replace(result.go);
        // 넘어가는 동안 버튼은 '로그인 중…' 그대로
        await new Promise((done) => setTimeout(done, 8000));
        return { error: null };
      }
      if (result.error && !result.needCode) setPassword("");
      return result;
    },
    { error: initialError ?? null },
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={nextPath ?? ""} />

      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          // "username" — iCloud 키체인이 이 필드를 계정 식별자로 보고 저장된 비밀번호와
          // 짝지어 자동 완성 제안. iOS PWA 는 Safari 와 쿠키를 공유하지 않아 홈 화면 앱에서
          // 로그인을 따로 하게 되므로 키체인 자동 완성이 특히 중요.
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="you@example.com"
        />
      </div>

      <div>
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPw ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="비밀번호"
            className="pr-12"
          />
          {/* 비밀번호 보기 — 아이폰 키보드에서 오타 확인 */}
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? "비밀번호 숨기기" : "비밀번호 보기"}
            aria-pressed={showPw}
            className="pressable tap-target absolute right-1 top-1/2 -translate-y-1/2 px-2 h-8 rounded-[var(--radius-sm)] text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)]"
          >
            {showPw ? "숨기기" : "보기"}
          </button>
        </div>
      </div>

      {/* 2단계 인증을 켠 계정 — 비밀번호가 맞으면 인증 앱 코드 칸 */}
      {state.needCode && (
        <div>
          <Label htmlFor="code">인증 코드 (6자리)</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            required
            autoFocus
            placeholder="인증 앱의 6자리"
          />
        </div>
      )}

      {(state.error || initialError) && (
        <p role="alert" className="text-body-s text-[var(--color-danger)]">
          {state.error ?? initialError}
        </p>
      )}

      <Button type="submit" size="lg" full disabled={pending}>
        {pending ? "로그인 중…" : "로그인"}
      </Button>
    </form>
  );
}
