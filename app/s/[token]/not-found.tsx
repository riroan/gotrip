import { Link2Off } from "lucide-react";
import { EmptyState } from "@/components/ui";

// 공유 링크를 받은 사람용 404 — 앱을 안 쓰는 가족이 '홈으로' 를 눌러 로그인 화면에 가지 않게.
export default function SharedNotFound() {
  return (
    <main className="min-h-dvh flex flex-col">
      <EmptyState
        icon={<Link2Off aria-hidden className="w-5 h-5 text-[var(--color-text-3)]" />}
        title="지금은 볼 수 없는 일정이야"
        description="공유를 껐거나 링크가 잘려서 왔을 수 있어. 보낸 사람에게 링크를 다시 받아 줘."
      />
    </main>
  );
}
