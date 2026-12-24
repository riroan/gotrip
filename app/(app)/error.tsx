"use client";

// 보호 영역 런타임 에러 화면. Next 기본 에러 화면 대신 앱 톤으로 + 다시 시도 / 홈.
// 오프라인이면 원인을 그쪽으로 안내.
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { isMissingChunk, reloadOnce } from "@/lib/stale-app";
import { Button, buttonClass, EmptyState } from "@/components/ui";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    if (isMissingChunk(error) && navigator.onLine) reloadOnce();
  }, [error]);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const missing = isMissingChunk(error);
  return (
    <EmptyState
        icon={<TriangleAlert aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
      title={offline ? "오프라인이라 화면을 못 불러왔어" : "문제가 생겼어"}
      description={
        offline
          ? "연결되면 다시 시도해줘. 한 번 열어본 여행은 오프라인에서도 열려."
          : missing
            ? "새 버전이 올라왔어. 앱을 새로 열게."
            : `잠시 후 다시 시도해줘.${error.digest ? ` (오류 코드 ${error.digest})` : ""}`
      }
      action={
        <div className="flex gap-2">
          <Button onClick={() => (missing ? window.location.reload() : reset())}>다시 시도</Button>
          <Link href="/" className={buttonClass({ variant: "tonal" })}>
            홈으로
          </Link>
        </div>
      }
    />
  );
}
