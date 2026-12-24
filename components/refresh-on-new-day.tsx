"use client";

// 서버에서 그린 화면(홈의 '여행 중 · DAY 6/30', '다음 일정')은 앱을 밤새 백그라운드에 뒀다가
// 아침에 복귀하면 어제 그대로 — 날짜가 바뀌었거나 오래 가려져 있다 다시 보이면 서버 데이터를 새로 받음.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const today = () => new Date().toDateString();

/** renderedAt: 서버가 그린 시각 — 미리 받아 두었거나 기기에 저장해 둔 홈을 먼저 보여 준 것이면 뒤에서 새로 받음 */
export function RefreshOnNewDay({ renderedAt }: { renderedAt: number }) {
  const router = useRouter();
  useEffect(() => {
    if (Math.abs(Date.now() - renderedAt) < 10_000) return;
    let left = false;
    // 닿는지부터 — 끊긴 채 refresh 하면 화면이 통째로 다시 열리고, 열릴 때마다 되풀이됨
    fetch("/api/health", { method: "HEAD", cache: "no-store" }).then(
      (r) => r.ok && !left && router.refresh(),
      () => undefined,
    );
    return () => {
      left = true;
    };
    // 화면이 붙을 때 한 번만 (기기 시계가 틀려도 되풀이되지 않게)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let shown = today();
    let hiddenAt = 0;
    const check = () => {
      if (document.visibilityState !== "visible") {
        hiddenAt ||= Date.now();
        return;
      }
      const now = today();
      // 날짜가 바뀌었거나 10분 넘게 가려져 있었으면 ('지금·다음 일정'은 시각에 따라 바뀜)
      const away = hiddenAt && Date.now() - hiddenAt > 10 * 60_000;
      hiddenAt = 0;
      if (now !== shown || away) {
        shown = now;
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", check);
    const id = window.setInterval(check, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(id);
    };
  }, [router]);
  return null;
}
