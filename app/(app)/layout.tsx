import Link from "next/link";
import { headers } from "next/headers";
import { logoutAction } from "./actions";
import { QueryProvider } from "@/lib/query-client";
import { ToastProvider } from "@/lib/toast";
import { OfflineIndicator } from "@/lib/offline-indicator";
import { BrandMark, IconButton, ConfirmProvider } from "@/components/ui";

// 보호된 루트의 공통 쉘. proxy 가 모든 경로에 세션을 강제.
// proxy 에서 x-user-email 헤더를 주입해주므로 서버 컴포넌트에서 바로 읽음.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const h = await headers();
  const email = h.get("x-user-email") ?? "unknown";

  return (
    <QueryProvider>
      <ToastProvider>
        <ConfirmProvider>
        <OfflineIndicator />
        <div className="min-h-dvh flex flex-col">
          <header
            // pt-safe / pl-safe / pr-safe: 노치·Dynamic Island 환경에서 로고/로그아웃이 잘리지 않게.
            // pl-safe / pr-safe 가 globals 에서 max(env, var(--*-safe-min)) 로 정의돼 있어
            // 아래 변수로 portrait(env=0) 에서도 최소 padding 을 보장 — 가장자리에 붙어
            // 잘려 보이는 인상 방지. 가로모드 노치(env>0) 면 노치만큼 자동 확장.
            className="sticky top-0 z-30 flex items-center justify-between py-3 pt-safe pl-safe pr-safe
                       [--pl-safe-min:1.5rem] [--pr-safe-min:1.5rem]
                       sm:[--pl-safe-min:2rem] sm:[--pr-safe-min:2rem]
                       lg:[--pl-safe-min:3rem] lg:[--pr-safe-min:3rem]
                       bg-[color-mix(in_oklab,var(--color-app)_82%,transparent)]
                       backdrop-blur-md border-b border-[var(--color-line)]"
          >
            <Link
              href="/"
              className="flex items-center"
              aria-label="홈으로"
            >
              <BrandMark className="text-[var(--text-title)]" />
            </Link>
            <form action={logoutAction}>
              <IconButton
                type="submit"
                size="sm"
                label={`${email} — 로그아웃`}
                title={email}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-4 h-4"
                  aria-hidden
                >
                  <path
                    d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </IconButton>
            </form>
          </header>

          <main className="flex-1 flex flex-col">{children}</main>
        </div>
        </ConfirmProvider>
      </ToastProvider>
    </QueryProvider>
  );
}
