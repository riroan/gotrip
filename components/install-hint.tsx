"use client";

// 아이폰 사파리에서 홈 화면에 추가 안 한 사람에게 한 번 — 앱으로 설치하면 전체 화면·오프라인 캐시·
// 홈 아이콘에서 진행 중 여행으로 바로 열림. iOS 는 설치 프롬프트 API 가 없어 방법을 직접 안내.
import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { ChevronRight, Share, SquarePlus, X } from "lucide-react";

const KEY = "gotrip:install-hint-dismissed";

function shouldShow(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // 사파리만 (iOS 의 크롬·인앱 브라우저는 홈 화면 추가 경로가 달라 안내가 틀림)
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|KAKAOTALK|NAVER|Instagram|FBAN|Line\//.test(ua);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && safari && !standalone && localStorage.getItem(KEY) !== "1";
}

export function InstallHint() {
  // 하이드레이션 뒤에만 판단 (서버는 기기를 모름)
  const hydrated = useHydrated();
  const [dismissed, setDismissed] = useState(false);
  let show = false;
  if (hydrated && !dismissed) {
    try {
      show = shouldShow();
    } catch {
      /* localStorage 막힘 등 — 안내 생략 */
    }
  }
  if (!show) return null;
  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  }
  return (
    <aside
      aria-label="홈 화면에 추가 안내"
      className="mb-5 flex items-start gap-3 px-3.5 py-3 rounded-[var(--radius-md)] border border-[var(--color-cyan)]/40 bg-[color-mix(in_oklab,var(--color-cyan)_8%,transparent)]"
    >
      <SquarePlus aria-hidden className="shrink-0 mt-0.5 w-5 h-5 text-[var(--color-cyan)]" />
      <p className="flex-1 min-w-0 text-caption text-[var(--color-text-2)] leading-relaxed">
        <b className="text-[var(--color-text)]">홈 화면에 추가</b>하면 앱처럼 전체 화면으로, 데이터가 끊겨도 일정이 열려.
        아래{" "}
        <Share aria-hidden className="inline w-4 h-4 align-[-0.2em] text-[var(--color-text)]" /> 공유
        <ChevronRight aria-hidden className="inline w-3.5 h-3.5 align-[-0.15em]" />
        &lsquo;홈 화면에 추가&rsquo;.
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="안내 닫기"
        className="pressable tap-target shrink-0 -mr-1 -mt-0.5 w-8 h-8 inline-flex items-center justify-center rounded-full text-[var(--color-text-3)]"
      >
        <X aria-hidden className="w-4 h-4" />
      </button>
    </aside>
  );
}
