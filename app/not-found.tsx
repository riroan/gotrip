import Link from "next/link";
import { buttonClass, EmptyState } from "@/components/ui";

// 없는 여행(삭제됨·잘못된 링크) 등 404.
export default function NotFound() {
  return (
    <main className="min-h-dvh flex flex-col">
      <EmptyState
        title="찾을 수 없어"
        description="삭제된 여행이거나 잘못된 링크야."
        action={
          <Link href="/" className={buttonClass()}>
            홈으로
          </Link>
        }
      />
    </main>
  );
}
