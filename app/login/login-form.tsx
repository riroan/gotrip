"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "./actions";

const initial: LoginState = { error: null };

export function LoginForm({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const [state, formAction, pending] = useActionState(loginAction, {
    error: initialError ?? null,
  });

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={nextPath ?? ""} />

      <div>
        <label htmlFor="email" className="block text-xs tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base text-white focus:outline-none focus:border-[color:var(--color-accent-cyan)]"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-xs tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base text-white focus:outline-none focus:border-[color:var(--color-accent-cyan)]"
        />
      </div>

      {(state.error || initialError) && (
        <p className="text-sm text-[color:var(--color-cat-food)]">
          {state.error ?? initialError}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-[color:var(--color-accent-cyan)] text-[color:var(--color-bg)] font-semibold py-3 disabled:opacity-60 disabled:cursor-not-allowed transition"
      >
        {pending ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
