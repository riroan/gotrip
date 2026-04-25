import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { BrandMark } from "@/components/ui";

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
    <main className="min-h-dvh flex flex-col px-6 pt-16 pb-12 relative overflow-hidden">
      {/* 배경: 3개 Day 컬러가 원형으로 번지는 앰비언트 글로우.
          실제 페이지 분위기를 잡아주되 폼을 방해하지 않게 blur + 낮은 opacity. */}
      <div aria-hidden className="absolute inset-0 -z-10 pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-[var(--color-cyan)] opacity-[0.04] blur-[120px]" />
        <div className="absolute top-[20%] right-[-20%] w-[60vw] h-[60vw] rounded-full bg-[var(--color-violet)] opacity-[0.04] blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[40vw] h-[40vw] rounded-full bg-[var(--color-amber)] opacity-[0.03] blur-[100px]" />
      </div>

      <div className="flex-1 flex flex-col justify-center max-w-sm w-full mx-auto">
        <BrandMark className="text-[var(--text-heading)] mb-8" />

        <h1 className="text-[var(--text-display)] font-bold tracking-tight leading-tight">
          여행을
          <br />
          여기에 모아.
        </h1>
        <p className="text-[var(--text-body-s)] text-[var(--color-text-3)] mt-3 mb-10">
          계획 단계에 집중한 혼자 쓰는 플래너. 로그인해서 시작.
        </p>

        <Suspense>
          <LoginForm nextPath={next} initialError={error} />
        </Suspense>
      </div>

      <p className="text-center font-mono text-[var(--text-micro)] tracking-wider uppercase text-[var(--color-text-4)] pb-safe">
        v1.0 · 1인 전용
      </p>
    </main>
  );
}
