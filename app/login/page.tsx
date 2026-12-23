import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GATE_EMAIL_HEADER, trustedGateEmail } from "@/lib/gate";
import { LoginForm } from "./login-form";
import { BrandMark } from "@/components/ui";

export const metadata = {
  title: "로그인 · gotrip",
};

type SearchParams = Promise<{ next?: string; error?: string; gate?: string }>;

// ?error= 는 정해진 코드만 — URL 의 글자를 그대로 띄우면 "계정 잠김, OO 로 연락" 같은
// 피싱 문구를 앱 화면에 심는 링크를 만들 수 있음.
const ERROR_MESSAGES: Record<string, string> = {
  session: "로그인이 끝났어 (오래 안 썼거나, 비밀번호 변경·다른 기기에서 로그아웃). 다시 로그인하면 보던 화면으로 돌아가.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { next, error, gate } = await searchParams;

  // Google 로그인 입구를 통과해 왔으면 비밀번호 없이 바로 (끊긴 세션도 여기서 새로 굽는다)
  if (gate !== "0" && trustedGateEmail((await headers()).get(GATE_EMAIL_HEADER))) {
    redirect(`/api/auth/gate${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }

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
        <BrandMark className="text-heading mb-8" />

        <h1 className="text-display font-bold tracking-tight leading-tight">
          여행을
          <br />
          여기에 모아.
        </h1>
        <p className="text-body-s text-[var(--color-text-3)] mt-3 mb-10">
          계획부터 여행 중 하루하루까지 — 혼자 쓰는 여행 플래너.
        </p>

        <Suspense>
          <LoginForm nextPath={next} initialError={error ? ERROR_MESSAGES[error] : undefined} />
        </Suspense>
      </div>

      <p className="text-center font-mono text-micro tracking-wider uppercase text-[var(--color-text-4)] pb-safe">
        1인 전용
      </p>
    </main>
  );
}
