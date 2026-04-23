import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "로그인 · gotrip",
};

type SearchParams = Promise<{ next?: string; error?: string }>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { next, error } = await searchParams;

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold mb-1 tracking-tight">gotrip</h1>
        <p className="text-sm text-[color:var(--color-fg-muted)] mb-8">
          여행 일정 플래너
        </p>

        <Suspense>
          <LoginForm nextPath={next} initialError={error} />
        </Suspense>
      </div>
    </main>
  );
}
