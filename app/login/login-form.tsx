"use client";

import { useActionState, useState } from "react";
import { loginAction } from "./actions";
import { Button, Input, Label } from "@/components/ui";

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const [showPw, setShowPw] = useState(false);
  const [state, formAction, pending] = useActionState(loginAction, {
    error: initialError ?? null,
  });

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
            autoComplete="current-password"
            placeholder="••••••••"
            className="pr-12"
          />
          {/* 비밀번호 보기 — 아이폰 키보드에서 오타 확인 */}
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? "비밀번호 숨기기" : "비밀번호 보기"}
            aria-pressed={showPw}
            className="pressable tap-target absolute right-1 top-1/2 -translate-y-1/2 px-2 h-8 rounded-[var(--radius-sm)] text-[var(--text-micro)] text-[var(--color-text-3)] hover:text-[var(--color-text)]"
          >
            {showPw ? "숨기기" : "보기"}
          </button>
        </div>
      </div>

      {(state.error || initialError) && (
        <p className="text-[var(--text-body-s)] text-[var(--color-danger)]">
          {state.error ?? initialError}
        </p>
      )}

      <Button type="submit" size="lg" full disabled={pending}>
        {pending ? "로그인 중…" : "로그인"}
      </Button>
    </form>
  );
}
