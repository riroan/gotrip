import Link from "next/link";
import { headers } from "next/headers";
import { logoutAction } from "./actions";
import { QueryProvider } from "@/lib/query-client";
import { ToastProvider } from "@/lib/toast";
import { OfflineIndicator } from "@/lib/offline-indicator";

// 보호된 루트의 공통 쉘. middleware가 이 트리 안의 모든 경로에 세션을 강제.
// middleware에서 x-user-email 헤더를 주입해주므로 서버 컴포넌트에서 바로 읽음.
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
      <OfflineIndicator />
      <div className="min-h-dvh flex flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between px-5 py-3 bg-[color:var(--color-bg)]/80 backdrop-blur border-b border-[color:var(--color-border)]">
          <Link href="/" className="font-bold tracking-tight text-lg">
            gotrip
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="text-xs text-[color:var(--color-fg-muted)] hover:text-white transition"
              title={email}
            >
              로그아웃
            </button>
          </form>
        </header>

        <main className="flex-1 flex flex-col">{children}</main>
      </div>
      </ToastProvider>
    </QueryProvider>
  );
}
