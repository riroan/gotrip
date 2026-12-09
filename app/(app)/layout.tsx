import Link from "next/link";
import { currentSession } from "@/lib/auth-server";
import { logoutAction } from "./actions";
import { QueryProvider } from "@/lib/query-client";
import { ReducedMotion } from "@/lib/motion-config";
import { ToastProvider } from "@/lib/toast";
import { OfflineIndicator } from "@/lib/offline-indicator";
import { PullToRefresh } from "@/lib/pull-to-refresh";
import { UpdateNotice } from "@/lib/update-notice";
import { BrandMark, IconButton, ConfirmProvider } from "@/components/ui";

// 보호된 루트의 공통 쉘. proxy 가 모든 경로에 세션을 강제.
// 이메일은 세션 토큰에서 직접 (proxy 가 넣는 헤더에 의존하지 않음).
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const email = (await currentSession())?.email ?? "unknown";

  return (
    <ReducedMotion>
    <QueryProvider>
      <ToastProvider>
        <ConfirmProvider>
        <OfflineIndicator />
        <PullToRefresh />
        <UpdateNotice />
        <div className="min-h-dvh flex flex-col">
          <header
            // padding 4 방향 모두 inline style — utility 의 .pt-safe / .pl-safe 가 portrait
            // (env=0) 에서 0 으로 전개되며 .py-3 / .px-* 를 override 하던 문제 일괄 회피.
            // 위: max(env, 0.75rem) — 노치 영역 회피 + portrait 에서도 최소 12px (py-3 동등)
            // 아래: 0.75rem 고정 — 헤더 아래는 노치 없음
            // 좌우: max(env, 2rem) — 가로 노치(landscape) 회피 + portrait 32px 인셋
            style={{
              paddingTop: "max(env(safe-area-inset-top), 0.75rem)",
              paddingBottom: "0.75rem",
              paddingLeft: "max(env(safe-area-inset-left), 1rem)",
              paddingRight: "max(env(safe-area-inset-right), 1rem)",
            }}
            className="sticky top-0 z-30 flex items-center justify-between
                       bg-[color-mix(in_oklab,var(--color-app)_82%,transparent)]
                       backdrop-blur-md border-b border-[var(--color-line)]"
          >
            <Link
              href="/"
              className="tap-target flex items-center"
              aria-label="홈으로"
            >
              <BrandMark className="text-title" />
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

          {/* overflow-x:clip — 모바일에서 자식 어딘가가 viewport 폭 넘기는 경우
              페이지 자체로 가로 스크롤 새는 거 차단. clip 은 hidden 과 달리 scroll
              container 안 만들어서 sticky 자식 동작 보존. */}
          <main className="flex-1 flex flex-col overflow-x-clip">{children}</main>
        </div>
        </ConfirmProvider>
      </ToastProvider>
    </QueryProvider>
    </ReducedMotion>
  );
}
