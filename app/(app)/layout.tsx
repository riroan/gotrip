import Link from "next/link";
import { Settings } from "lucide-react";
import { currentSession } from "@/lib/auth-server";
import { QueryProvider } from "@/lib/query-client";
import { ReducedMotion } from "@/lib/motion-config";
import { ToastProvider } from "@/lib/toast";
import { OfflineIndicator } from "@/lib/offline-indicator";
import { PullToRefresh } from "@/lib/pull-to-refresh";
import { UpdateNotice } from "@/lib/update-notice";
import { BrandMark, ConfirmProvider, iconButtonClass } from "@/components/ui";
import { HideOnTripDetail } from "./hide-on-trip-detail";

// 보호된 루트의 공통 쉘. proxy 가 모든 경로에 세션을 강제.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await currentSession(); // 요청당 한 번만 확인(cache) — 페이지가 이미 하는 일
  return (
    <ReducedMotion>
    <QueryProvider userId={session?.sub ?? ""}>
      <ToastProvider>
        <ConfirmProvider>
        <OfflineIndicator />
        <PullToRefresh />
        <UpdateNotice />
        <div className="min-h-dvh flex flex-col">
          <HideOnTripDetail>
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
            <div className="flex items-center gap-1">
            {/* 설정 — 비밀번호 변경·다른 기기 로그아웃 */}
            {/* 로그아웃은 설정에만 — 여기 있으면 확인 없이 한 번 잘못 눌러도 로그인이 풀렸음 */}
            <Link href="/settings" aria-label="설정" className={iconButtonClass("md")}>
              <Settings aria-hidden className="w-5 h-5" />
            </Link>
            </div>
          </header>
          </HideOnTripDetail>

          {/* overflow-x:clip — 모바일에서 자식 어딘가가 viewport 폭 넘기는 경우
              페이지 자체로 가로 스크롤 새는 거 차단. clip 은 hidden 과 달리 scroll
              container 안 만들어서 sticky 자식 동작 보존. */}
          <main className="flex-1 flex flex-col overflow-x-clip pl-safe pr-safe">{children}</main>
        </div>
        </ConfirmProvider>
      </ToastProvider>
    </QueryProvider>
    </ReducedMotion>
  );
}
